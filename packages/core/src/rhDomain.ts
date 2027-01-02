import { abs, add, C, cos, div, exp, isFiniteC, log, mul, sin, sub, tan, type Complex } from "./complexArithmetic";
import { parseComplexExpressionAst } from "./complexExpressionAst";
import type { ComplexExpressionAst } from "./complexAnalysisDocument";
import { structuralHash } from "./documentIdentity";
import { rhComplexPower, rhSample, rhUnavailable, type RHSample } from "./rhPowers";
import { rhZeta } from "./rhZeta";

type Calculate = (z: Complex) => RHSample;
const failed = (sample: RHSample) => sample.status !== "ok";
const branchCut = (value: Complex) => value.im === 0 && value.re < 0;

/** Reuse the controlled complex AST and arithmetic, with explicit masks at
 * known branch boundaries and unresolved nonfinite general expressions. */
function compile(node: ComplexExpressionAst): Calculate {
  switch (node.type) {
    case "number": return () => rhSample(C(node.value));
    case "constant": return () => rhSample(node.name === "i" ? C(0, 1) : C(node.name === "pi" ? Math.PI : Math.E));
    case "variable": return z => rhSample(z);
    case "unary": {
      const calculate = compile(node.argument);
      return z => {
        const value = calculate(z);
        return value.status === "ok" ? rhSample(C(-value.value.re, -value.value.im)) : value;
      };
    }
    case "binary": {
      const calculateLeft = compile(node.left), calculateRight = compile(node.right);
      return z => {
        const left = calculateLeft(z), right = calculateRight(z);
        if (left.status !== "ok") return left;
        if (right.status !== "ok") return right;
        const a = left.value, b = right.value;
        switch (node.operator) {
          case "+": return rhSample(add(a, b));
          case "-": return rhSample(sub(a, b));
          case "*": return rhSample(mul(a, b));
          case "/": return b.re !== 0 || b.im !== 0 ? rhSample(div(a, b)) :
            node.right.type === "variable" && (node.left.type === "number" || node.left.type === "constant") && left.modulus > 0
              ? rhUnavailable("pole", "Nonzero numerator at the origin over z.") :
                rhUnavailable("unresolved", "A zero denominator requires local analysis.");
          case "^": return branchCut(a) && !(b.im === 0 && Number.isSafeInteger(b.re))
            ? rhUnavailable("branch_cut", "Negative real logarithm cut.") : rhComplexPower(a, b);
        }
      };
    }
    case "call": {
      const calculate = compile(node.argument);
      const elementary = { sin, cos, tan, exp, abs: (value: Complex) => C(abs(value)), log };
      return z => {
        const input = calculate(z);
        if (input.status !== "ok") return input;
        const value = input.value;
        if ((node.name === "log" || node.name === "sqrt") && branchCut(value))
          return rhUnavailable("branch_cut", "Negative real logarithm cut.");
        if (node.name === "log" && input.modulus === 0) return rhUnavailable("domain", "Logarithmic singularity.");
        if (node.name === "sqrt") return rhComplexPower(value, C(.5));
        return rhSample(elementary[node.name](value));
      };
    }
  }
}

export function compileRHDomain(source: string): Calculate {
  const parsed = parseComplexExpressionAst(source, ["z"]);
  if (!parsed.ast || parsed.error) return () => rhUnavailable("domain", parsed.error?.message ?? "Invalid complex expression.");
  return compile(parsed.ast);
}

export type RHRegion = Readonly<{
  minRe: number; maxRe: number; minIm: number; maxIm: number; size: number;
}>;
export type RHDomainCell = Readonly<{ index: number; coordinate: Complex; sample: RHSample }>;
export type RHDomainGrid = Readonly<{
  source: string;
  region: RHRegion;
  revision: string;
  cells: readonly RHDomainCell[];
  valid: number;
  masked: number;
  refined?: readonly RHDomainCell[];
  unresolvedRefinements?: number;
  unresolvedSubdivision?: number;
}>;

function variation(a: RHSample, b: RHSample) {
  if (a.status !== "ok" || b.status !== "ok") return a.status === b.status ? 0 : 10;
  if (a.modulus <= 1e-12 || b.modulus <= 1e-12)
    return a.modulus === b.modulus ? 0 : 10;
  const delta = a.phase! - b.phase!;
  return Math.max(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
    Math.abs(Math.log(a.modulus) - Math.log(b.modulus)));
}

export function rhDomainGrid(source: string, region: RHRegion, budget = 300, signal?: AbortSignal, adaptive = false, threshold = 1, depth = 1): RHDomainGrid {
  const { minRe, maxRe, minIm, maxIm, size } = region;
  if (![minRe, maxRe, minIm, maxIm, maxRe - minRe, maxIm - minIm].every(Number.isFinite) ||
      minRe >= maxRe || minIm >= maxIm || ![33, 65, 129].includes(size) ||
      ![.25,.5,1,2].includes(threshold) || ![1,2].includes(depth)) throw Error("Invalid complex sampling region or refinement threshold.");
  const point: Calculate = source === "ζ" ? z => rhZeta(z, { budget, signal }).sample : compileRHDomain(source);
  const cells: RHDomainCell[] = [];
  let valid = 0;
  for (let row = 0; row < size; row++) {
    if (signal?.aborted) throw Error("Complex grid calculation cancelled.");
    for (let column = 0; column < size; column++) {
      const coordinate = C(minRe + (maxRe - minRe) * (column / (size - 1)),
        maxIm - (maxIm - minIm) * (row / (size - 1)));
      const sample = point(coordinate);
      if (!failed(sample)) valid++;
      cells.push({ index: cells.length, coordinate, sample });
    }
  }
  const grid = { source, region, revision: structuralHash({ source, region, budget, algorithm: "rh-domain-v1",
    ...(adaptive ? { adaptive: true, ...(threshold !== 1 ? {threshold} : {}), ...(depth === 2 ? {depth} : {}) } : {}) }),
    cells, valid, masked: cells.length - valid };
  if (!adaptive) return grid;
  const flagged: { index: number; score: number }[] = [];
  for (let i = 0; i < size * (size - 1); i++) {
    if (i % size === size - 1) continue;
    const [a, b, c, d] = [cells[i], cells[i + 1], cells[i + size], cells[i + size + 1]].map(cell => cell.sample);
    const corners = [a,b,c,d];
    const phases = corners.flatMap(sample => sample.status === "ok" && sample.phase !== null ? [sample.phase] : []);
    const tl = cells[i].coordinate, br = cells[i + size + 1].coordinate;
    const pole = source === "ζ" && tl.re <= 1 && br.re >= 1 && tl.im >= 0 && br.im <= 0;
    const special = depth === 2 && (pole || Math.max(...phases) - Math.min(...phases) > Math.PI ||
      corners.some(sample => sample.status === "ok" && sample.modulus < 1e-4));
    const score = Math.max(special ? 20 : 0, variation(a, b), variation(a, c), variation(c, d), variation(b, d));
    if (score > threshold) flagged.push({ index: i, score });
  }
  flagged.sort((a, b) => b.score - a.score || a.index - b.index);
  const sampleInside = (index: number, x: number, y: number) => {
    if (signal?.aborted) throw Error("Complex grid calculation cancelled.");
    const a = cells[index].coordinate, b = cells[index + size + 1].coordinate;
    const coordinate = x === .5 && y === .5 ? C((a.re + b.re) / 2, (a.im + b.im) / 2)
      : C(a.re + (b.re - a.re) * x, a.im + (b.im - a.im) * y);
    return { index, coordinate, sample: point(coordinate) };
  };
  const parents = flagged.slice(0, depth === 2 ? 256 : 512);
  const refined = parents.map(({index}) => sampleInside(index,.5,.5));
  const second = depth === 2 ? parents.slice(0, Math.floor((512 - refined.length) / 4)) : [];
  for (const {index} of second)
    for (const y of [.25,.75]) for (const x of [.25,.75]) refined.push(sampleInside(index,x,y));
  return { ...grid, refined, unresolvedRefinements: flagged.length - parents.length,
    ...(depth === 2 ? {unresolvedSubdivision:parents.length - second.length} : {}) };
}

export function rhCompareDomainGrids(left: RHDomainGrid, right: RHDomainGrid): readonly (number | null)[] | null {
  if (left.cells.length !== right.cells.length || structuralHash(left.region) !== structuralHash(right.region) ||
      left.cells.some((cell, i) => cell.coordinate.re !== right.cells[i].coordinate.re ||
        cell.coordinate.im !== right.cells[i].coordinate.im)) return null;
  return left.cells.map((cell, i) => {
    const b = right.cells[i].sample;
    if (cell.sample.status !== "ok" || b.status !== "ok") return null;
    const delta = abs(sub(cell.sample.value, b.value));
    return Number.isFinite(delta) ? delta : null;
  });
}

/** Observable midpoint deviation from the bilinear interpolation of its four
 * source corners. A masked corner or midpoint makes the diagnostic unavailable. */
export function rhMidpointDeviation(grid: RHDomainGrid, midpoint: RHDomainCell) {
  const i = midpoint.index, n = grid.region.size;
  const corners = [i, i + 1, i + n, i + n + 1].map(index => grid.cells[index]?.sample);
  if (midpoint.sample.status !== "ok" || corners.some(sample => sample?.status !== "ok")) return null;
  const a = grid.cells[i].coordinate, b = grid.cells[i + n + 1].coordinate;
  const x = (midpoint.coordinate.re - a.re) / (b.re - a.re);
  const y = (midpoint.coordinate.im - a.im) / (b.im - a.im);
  const weights = [(1-x)*(1-y),x*(1-y),(1-x)*y,x*y];
  let re = 0, im = 0;
  for (const [j,sample] of corners.entries()) {
    if (sample?.status !== "ok") return null;
    re += sample.value.re * weights[j];
    im += sample.value.im * weights[j];
  }
  const deviation = Math.hypot(midpoint.sample.value.re - re, midpoint.sample.value.im - im);
  return Number.isFinite(deviation) ? deviation : null;
}

export function rhZetaPointKind(point: Complex) {
  if (!isFiniteC(point)) return "invalid";
  if (point.re === 1 && point.im === 0) return "pole";
  if (point.im === 0 && point.re < 0 && Number.isSafeInteger(point.re) && point.re % 2 === 0) return "trivial_zero";
  if (point.re > 1) return "nonzero_by_euler_product";
  if (point.re > 0 && point.re < 1) return "critical_strip";
  return "outside_open_strip";
}
