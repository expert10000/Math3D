import type { ComplexAnalysisDocument, ComplexContourRecord, ComplexExpressionAst, ComplexPoint } from '@math3d/core';
import { abs, add, C, mul, scale, sub, type Complex } from './complex';
import { compileComplexExpressionAstPreview } from './complexExpr';
import { complexMapTriangleTouchesCut } from './complexMapBranches';
import { inspectRationalFunction } from './rationalInspector';

type Evaluator = (point: ComplexPoint) => Complex;
const finite = (z: Complex) => Number.isFinite(z.re) && Number.isFinite(z.im);
const midpoint = (a: ComplexPoint, b: ComplexPoint) => C((a.re + b.re) / 2, (a.im + b.im) / 2);

/** Only an explicitly closed contour may acquire a closing edge. */
export function complexContourPath(contour: ComplexContourRecord): readonly ComplexPoint[] {
  const points = contour.points;
  if (!contour.closed || points.length < 3) return points;
  const first = points[0]!, last = points.at(-1)!;
  return first.re === last.re && first.im === last.im ? points : [...points, first];
}

/** Resolve the ordered inputs without detaching them from the document generation. */
export function selectComplexContours(document: ComplexAnalysisDocument, contourIds?: readonly string[]) {
  if (contourIds === undefined) return document.contours;
  const records = new Map<string, ComplexContourRecord | null>();
  for (const record of document.contours) records.set(record.contourId, records.has(record.contourId) ? null : record);
  if (new Set(contourIds).size !== contourIds.length || contourIds.some(id => !records.get(id))) {
    throw new TypeError('Analysis requires distinct, uniquely identified contours in the current document.');
  }
  return contourIds.map(id => records.get(id)!);
}

export function complexContourPreflight(document: ComplexAnalysisDocument, contours = document.contours) {
  const branches: Evaluator[] = [];
  let holomorphic = true;
  const visit = (node: ComplexExpressionAst) => {
    if (node.type === 'call') {
      if (node.name === 'abs') holomorphic = false;
      if (node.name === 'sqrt' || node.name === 'log') addBranch(node.argument);
      visit(node.argument);
    } else if (node.type === 'binary') {
      if (node.operator === '^') {
        const exponent = compileComplexExpressionAstPreview(node.right, []).fn?.({});
        if (!exponent || exponent.im !== 0 || !Number.isInteger(exponent.re)) addBranch(node.left);
      }
      visit(node.left); visit(node.right);
    } else if (node.type === 'unary') visit(node.argument);
    else if (node.type === 'variable' && node.name !== 'z') holomorphic = false;
  };
  const addBranch = (argument: ComplexExpressionAst) => {
    if (compileComplexExpressionAstPreview(argument, []).fn) return;
    const compiled = compileComplexExpressionAstPreview(argument, document.function.allowedVariables).fn;
    if (compiled) branches.push(z => compiled({ z, u: z.re, v: z.im }));
  };
  visit(document.function.normalizedAst);
  const paths = contours.map(complexContourPath);
  const rational = inspectRationalFunction(document.function.sourceText);
  const poles = rational?.error ? [] : rational?.poles ?? [];
  let branchCutCrossings = 0, nearPole = false;
  for (const path of paths) for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, d = sub(b, a), length2 = d.re * d.re + d.im * d.im;
    for (const pole of poles) {
      const t = Math.max(0, Math.min(1, ((pole.point.re - a.re) * d.re + (pole.point.im - a.im) * d.im) / (length2 || 1)));
      if (abs(sub(pole.point, add(a, scale(d, t)))) <= Math.max(1e-4, document.sampling.tolerance * 10)) nearPole = true;
    }
    // These are the principal seams of the actual AST evaluator, including shifted arguments.
    if (branches.some(evaluate => {
      let previous = evaluate(a);
      for (let j = 1; j <= 4; j++) {
        const next = evaluate(add(a, scale(d, j / 4)));
        if (!finite(previous) || !finite(next) || complexMapTriangleTouchesCut([previous, next, next], 0)) return true;
        previous = next;
      }
      return false;
    })) branchCutCrossings++;
  }
  return { paths, branchCutCrossings, nearPole, holomorphic };
}

export type ComplexContourBudget = { evaluations: number; validEvaluations: number; maximum: number; limited: boolean };
export const createComplexContourBudget = (): ComplexContourBudget => ({ evaluations: 0, validEvaluations: 0, maximum: 20000, limited: false });

/** Adaptive Simpson estimate with a shared evaluation budget; never returns a partial integral as a result. */
export function integrateComplexPath(path: readonly ComplexPoint[], evaluate: Evaluator, tolerance: number, budget: ComplexContourBudget) {
  let error = 0, valid = path.length >= 2;
  const at = (z: ComplexPoint): Complex | null => {
    if (budget.evaluations >= budget.maximum) { budget.limited = true; return null; }
    budget.evaluations++;
    const value = evaluate(z);
    if (!finite(value)) { valid = false; return null; }
    budget.validEvaluations++;
    return value;
  };
  const simpson = (a: Complex, m: Complex, b: Complex, dz: Complex) => mul(scale(add(add(a, scale(m, 4)), b), 1 / 6), dz);
  const recurse = (a: ComplexPoint, b: ComplexPoint, fa: Complex, fm: Complex, fb: Complex, whole: Complex, tol: number, depth: number): Complex => {
    const m = midpoint(a, b), fl = at(midpoint(a, m)), fr = at(midpoint(m, b));
    if (!fl || !fr) return C();
    const left = simpson(fa, fl, fm, sub(m, a)), right = simpson(fm, fr, fb, sub(b, m));
    const difference = sub(add(left, right), whole), estimate = abs(difference) / 15;
    if (!Number.isFinite(estimate)) { valid = false; return C(); }
    if (estimate <= tol || depth >= 12) {
      if (estimate > tol) budget.limited = true;
      error += estimate;
      return add(add(left, right), scale(difference, 1 / 15));
    }
    if (budget.limited) return C();
    return add(recurse(a, m, fa, fl, fm, left, tol / 2, depth + 1), recurse(m, b, fm, fr, fb, right, tol / 2, depth + 1));
  };
  let value = C();
  for (let i = 1; i < path.length && valid && !budget.limited; i++) {
    const a = path[i - 1]!, b = path[i]!, fa = at(a), fm = at(midpoint(a, b)), fb = at(b);
    if (!fa || !fm || !fb) break;
    value = add(value, recurse(a, b, fa, fm, fb, simpson(fa, fm, fb, sub(b, a)), tolerance / (path.length - 1), 0));
  }
  const qualified = valid && !budget.limited && finite(value);
  return { value: qualified ? value : null, error: qualified ? error : null, qualified };
}

/** Coarse/fine phase sampling is numerical evidence, not a proof of an argument-principle count. */
export function estimateComplexPathWinding(path: readonly ComplexPoint[], evaluate: Evaluator): number | null {
  if (path.length < 4 || abs(sub(path[0]!, path.at(-1)!)) > 1e-8) return null;
  const segments = path.length - 1, initial = Math.max(4, Math.ceil(256 / segments));
  const measure = (subdivisions: number) => {
    let total = 0, previous = evaluate(path[0]!);
    if (!finite(previous) || abs(previous) < 1e-12) return null;
    for (let i = 1; i < path.length; i++) for (let j = 1; j <= subdivisions; j++) {
      const a = path[i - 1]!, b = path[i]!, current = evaluate(add(a, scale(sub(b, a), j / subdivisions)));
      if (!finite(current) || abs(current) < 1e-12) return null;
      const phaseDifference = Math.atan2(current.im, current.re) - Math.atan2(previous.im, previous.re);
      const delta = Math.atan2(Math.sin(phaseDifference), Math.cos(phaseDifference));
      if (Math.abs(delta) > Math.PI / 3) return null;
      total += delta; previous = current;
    }
    return total / (2 * Math.PI);
  };
  let previous: number | null = null;
  for (let n = initial; n * segments <= 32768; n *= 2) {
    const current = measure(n);
    if (current != null && previous != null && Math.abs(current - previous) < 1e-5 && Math.abs(current - Math.round(current)) < 1e-5) return current;
    previous = current;
  }
  return null;
}
