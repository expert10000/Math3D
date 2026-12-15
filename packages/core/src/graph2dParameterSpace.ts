import { structuralHash } from "./documentIdentity";
import { analyzeGraph2DCriticalPoints } from "./graph2dCriticalPoints";
import { createGraph2DDocument, type Graph2DDocument, type Graph2DExplicitObject, type Graph2DGraphObject } from "./graph2dDocument";
import { differentiateGraph2DExpression, numericalGraph2DDerivative } from "./graph2dDerivatives";
import { evaluateGraph2DExpression, parseGraph2DExpression } from "./graph2dExpression";
import { resolveGraph2DParameterExpressions } from "./graph2dParameterExpressions";
import { previewGraph2DParameterValues } from "./graph2dParameters";
import { graph2DPolynomialCoefficients, isolateGraph2DPolynomialRoots } from "./graph2dPolynomialRoots";

export const GRAPH2D_PARAMETER_SPACE_MAX_SLICES = 161;
const MAX_TRANSITIONS = 16;
const MAX_NUMERICAL_ROOTS = 48;

export type Graph2DParameterSpaceRequest = {
  objectId: string;
  parameterName: string;
  xMin: number;
  xMax: number;
};
export type Graph2DParameterRoot = {
  x: number;
  residual: number;
  slope: number | null;
  sensitivity: number | null;
  multiplicity: number | null;
  possibleMultiple: boolean;
  stability: "stable" | "unstable" | "zero-slope" | "unresolved";
};
export type Graph2DParameterSlice = {
  parameter: number;
  roots: Graph2DParameterRoot[];
  status: "resolved" | "partial" | "undefined" | "all-x";
  method: "polynomial" | "numerical";
};
type BranchPoint = { parameter: number; root: Graph2DParameterRoot };
export type Graph2DParameterTransition = {
  kind: "multiple-root" | "root-count-change" | "stability-change" | "all-x";
  from: number;
  to: number;
  before: number | null;
  after: number | null;
  root?: Graph2DParameterRoot;
};
export type Graph2DParameterSpaceResult = {
  fingerprint: string;
  slices: Graph2DParameterSlice[];
  branches: { id: number; points: BranchPoint[] }[];
  transitions: Graph2DParameterTransition[];
  interval: { min: number; max: number };
  coarsened: boolean;
  transitionsTruncated: boolean;
};

/** Vary the control value without invalidating the family. Derived values are recalculated per slice. */
export function graph2DParameterSpaceFingerprint(document: Graph2DDocument, request: Graph2DParameterSpaceRequest): string {
  return structuralHash({
    documentId: document.identity.id,
    object: document.source.objects.find(object => object.id === request.objectId) ?? null,
    variables: document.source.variables.map(variable => variable.expression || variable.name === request.parameterName
      ? { ...variable, value: 0 } : variable),
    request,
  });
}

export function graph2DParameterSpaceFunction(document: Graph2DDocument, object?: Graph2DGraphObject): Graph2DExplicitObject | null {
  if (object?.kind === "explicit-cartesian") return object;
  if (object?.kind !== "time-ode") return null;
  const parsed = parseGraph2DExpression(object.expression.source, ["x", ...document.source.variables.map(variable => variable.name)]);
  if (!parsed.ok) return null;
  return { id: object.id, kind: "explicit-cartesian", label: object.label, domain: object.stateDomain,
    expression: { source: object.expression.source, variable: "x", ast: parsed.ast } };
}

function setup(document: Graph2DDocument, request: Graph2DParameterSpaceRequest) {
  const selected = document.source.objects.find(entry => entry.id === request.objectId);
  const object = graph2DParameterSpaceFunction(document, selected);
  const parameter = document.source.variables.find(entry => entry.name === request.parameterName);
  if (!object) throw new TypeError("Select an explicit Cartesian function or an autonomous scalar ODE.");
  const isOde = selected?.kind === "time-ode";
  if (!parameter?.control) throw new TypeError("Choose a saved slider parameter from this graph.");
  const interval = { min: Math.max(object.domain.min, request.xMin), max: Math.min(object.domain.max, request.xMax) };
  if (!Number.isFinite(interval.min) || !Number.isFinite(interval.max) || !Number.isFinite(interval.max - interval.min) ||
      interval.min >= interval.max || !Number.isFinite(request.xMin) || !Number.isFinite(request.xMax))
    throw new RangeError("Choose finite increasing root bounds that overlap the function domain.");
  const contains = (x: number) => x >= interval.min && x <= interval.max &&
    (x !== object.domain.min || object.domain.includeMin) && (x !== object.domain.max || object.domain.includeMax);
  const control = parameter.control;
  const first = differentiateGraph2DExpression(object.expression.ast, 1);
  const hasDerived = document.source.variables.some(variable => variable.expression !== undefined);
  const evaluateScope = (value: number) => {
    const changed = document.source.variables.map(variable => variable.name === parameter.name ? { ...variable, value } : variable);
    return Object.fromEntries((hasDerived ? resolveGraph2DParameterExpressions(changed) : changed)
      .map(variable => [variable.name, variable.value]));
  };
  const read = (scope: Readonly<Record<string, number>>, x: number) => {
    const value = evaluateGraph2DExpression(object.expression.ast, { ...scope, x });
    return value.ok ? value.value : null;
  };
  const slopeAt = (scope: Readonly<Record<string, number>>, x: number) => {
    if (first.ok) {
      const result = evaluateGraph2DExpression(first.ast, { ...scope, x });
      if (result.ok) return result.value;
    }
    const result = numericalGraph2DDerivative(object.expression.ast, scope, object.domain, x, 1, 1e-5);
    return "value" in result ? result.value : null;
  };

  const slice = (value: number): Graph2DParameterSlice => {
    if (!Number.isFinite(value) || value < control.min || value > control.max) throw new RangeError("The value must be in the slider range.");
    let scope: Readonly<Record<string, number>>;
    try { scope = evaluateScope(value); }
    catch { return { parameter: value, roots: [], status: "undefined", method: "numerical" }; }
    const coefficients = graph2DPolynomialCoefficients(object.expression.ast.root, scope);
    if (coefficients?.length === 1 && coefficients[0] === 0)
      return { parameter: value, roots: [], status: "all-x", method: "polynomial" };
    const isolated = coefficients ? isolateGraph2DPolynomialRoots(coefficients, interval.min, interval.max) : null;
    const method = isolated ? "polynomial" : "numerical";
    let numerical;
    if (!isolated) {
      try {
        const preview = previewGraph2DParameterValues(document, { [parameter.name]: value });
        const current = isOde ? createGraph2DDocument({
          source: { objects: [object], variables: preview.source.variables, assumptions: preview.source.assumptions },
          stableKey: { documentId: document.identity.id, objectId: object.id },
        }) : preview;
        numerical = analyzeGraph2DCriticalPoints({ document: current, objectId: object.id, interval, maxEvaluations: 3200 });
      } catch {
        return { parameter: value, roots: [], status: "undefined", method };
      }
    }
    const candidates = isolated
      ? isolated.filter(root => contains(root.x)).map(root => ({ ...root, possibleMultiple: root.multiplicity > 1 }))
      : (numerical?.candidates ?? []).filter(root => root.kind === "zero" && contains(root.x)).slice(0, MAX_NUMERICAL_ROOTS)
        .map(root => ({ x: root.x, multiplicity: null, possibleMultiple: root.multiplicity === "even-possible" }));
    const h = Math.min((control.max - control.min) / 8, Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(value)));
    const lower = Math.max(control.min, value - h), upper = Math.min(control.max, value + h);
    let scopes: [Readonly<Record<string, number>>, Readonly<Record<string, number>>] | null = null;
    if (upper > lower && candidates.length) {
      try { scopes = [evaluateScope(lower), evaluateScope(upper)]; } catch { /* Sensitivity is unavailable near this parameter. */ }
    }
    const roots: Graph2DParameterRoot[] = candidates.flatMap(candidate => {
      const residual = read(scope, candidate.x);
      if (residual === null) return [];
      const slope = slopeAt(scope, candidate.x);
      const zeroSlope = candidate.multiplicity !== null && candidate.multiplicity > 1 ||
        slope === 0 || !isolated && slope !== null && Math.abs(slope) < 1e-8;
      const stability: Graph2DParameterRoot["stability"] = zeroSlope ? "zero-slope" : slope === null ? "unresolved" : slope < 0 ? "stable" : "unstable";
      const a = scopes && stability !== "zero-slope" ? read(scopes[0], candidate.x) : null;
      const b = scopes && stability !== "zero-slope" ? read(scopes[1], candidate.x) : null;
      const sensitivity = a !== null && b !== null && slope !== null && slope !== 0
        ? -(b - a) / (upper - lower) / slope : null;
      return [{
        ...candidate, residual: Math.abs(residual), slope, stability,
        sensitivity: sensitivity !== null && Number.isFinite(sensitivity) ? sensitivity : null,
      }];
    }).sort((a, b) => a.x - b.x);
    const unresolved = numerical?.status !== "complete" || candidates.length >= MAX_NUMERICAL_ROOTS;
    const status = roots.length !== candidates.length || !isolated && unresolved ? "partial" : "resolved";
    return { parameter: value, roots, status, method };
  };
  return { slice, control, interval };
}

export const analyzeGraph2DParameterSlice = (document: Graph2DDocument, request: Graph2DParameterSpaceRequest, value: number) =>
  setup(document, request).slice(value);

function trackBranches(slices: readonly Graph2DParameterSlice[], xSpan: number) {
  const branches: Graph2DParameterSpaceResult["branches"] = [];
  let active: { root: Graph2DParameterRoot; branch: number }[] = [];
  let previous: Graph2DParameterSlice | null = null;
  const newBranch = (point: BranchPoint, shared?: BranchPoint) => {
    const id = branches.length;
    branches.push({ id, points: shared ? [shared, point] : [point] });
    return id;
  };
  for (const slice of slices) {
    const last = previous;
    previous = slice;
    const step = last ? slice.parameter - last.parameter : 0;
    const uninterrupted = last && last.status === "resolved" && slice.status === "resolved";
    if (!uninterrupted) active = [];
    const point = (index: number) => ({ parameter: slice.parameter, root: slice.roots[index] });
    const matches = active.flatMap((entry, from) => slice.roots.map((root, to) => {
      const predicted = entry.root.x + Math.max(-xSpan / 5, Math.min(xSpan / 5, (entry.root.sensitivity ?? 0) * step));
      const backward = root.x - Math.max(-xSpan / 5, Math.min(xSpan / 5, (root.sensitivity ?? 0) * step));
      return { from, to, score: (Math.abs(root.x - predicted) + Math.abs(entry.root.x - backward)) / 2 };
    })).sort((a, b) => a.score - b.score);
    const used = new Set<number>(), next = new Map<number, number>();
    for (const match of matches) {
      if (match.score > xSpan / 6 || used.has(match.from) || next.has(match.to)) continue;
      used.add(match.from);
      const branch = active[match.from].branch;
      branches[branch].points.push(point(match.to));
      next.set(match.to, branch);
    }
    const meeting = (root: Graph2DParameterRoot, options: readonly Graph2DParameterRoot[]) =>
      options.filter(candidate => (candidate.multiplicity ?? 0) > 1 && Math.abs(candidate.x - root.x) <= xSpan / 6)
        .sort((a, b) => Math.abs(a.x - root.x) - Math.abs(b.x - root.x))[0];
    if (last && uninterrupted) for (const [index, entry] of active.entries()) {
      if (used.has(index)) continue;
      const root = meeting(entry.root, slice.roots);
      if (root) branches[entry.branch].points.push({ parameter: slice.parameter, root });
    }
    active = slice.roots.map((root, index) => {
      const shared = last && uninterrupted ? meeting(root, last.roots) : null;
      return { root, branch: next.get(index) ?? newBranch(point(index), shared && last ? { root: shared, parameter: last.parameter } : undefined) };
    });
  }
  return branches;
}

const signature = (slice: Graph2DParameterSlice) =>
  slice.roots.map(root => `${root.stability}:${root.multiplicity ?? "?"}`).sort().join(",");
const multiple = (slice: Graph2DParameterSlice) =>
  slice.roots.some(root => (root.multiplicity ?? 0) > 1);

/** Bounded slice sweep with predictor-assisted continuation and refined transition brackets. */
export function analyzeGraph2DParameterSpace(document: Graph2DDocument, request: Graph2DParameterSpaceRequest): Graph2DParameterSpaceResult {
  const { slice, control, interval } = setup(document, request);
  const stepCount = Math.ceil((control.max - control.min) / control.step - 1e-10);
  const count = Math.min(stepCount + 1, GRAPH2D_PARAMETER_SPACE_MAX_SLICES);
  const slices = Array.from({ length: count }, (_, index) => {
    const tick = Math.round(index * stepCount / (count - 1));
    const value = index === 0 ? control.min : index === count - 1 ? control.max
      : Math.max(control.min, Math.min(control.max, control.min + tick * control.step));
    return slice(value);
  });
  const transitions: Graph2DParameterTransition[] = [];
  let transitionsTruncated = false;
  const add = (transition: Graph2DParameterTransition) => {
    if (transitions.length < MAX_TRANSITIONS) transitions.push(transition);
    else transitionsTruncated = true;
  };
  for (const [index, current] of slices.entries()) {
    const last = slices[index - 1];
    const next = slices[index + 1];
    if (current.status === "all-x" && last?.status !== "all-x") {
      add({ kind: "all-x", from: current.parameter, to: current.parameter, before: null, after: null });
    }
    if (multiple(current) && (last && signature(last) !== signature(current) || next && signature(next) !== signature(current))) {
      for (const root of current.roots.filter(candidate => (candidate.multiplicity ?? 0) > 1)) {
        add({ kind: "multiple-root", from: current.parameter, to: current.parameter,
          before: last?.status === "resolved" ? last.roots.length : null, after: next?.status === "resolved" ? next.roots.length : null, root });
      }
    }
    if (!last || current.status !== "resolved" || last.status !== "resolved" || multiple(last) || multiple(current) ||
      signature(last) === signature(current)) continue;
    if (transitions.length >= MAX_TRANSITIONS) { transitionsTruncated = true; continue; }
    const kind = last.roots.length !== current.roots.length ? "root-count-change" : "stability-change";
    let left = last.parameter, right = current.parameter;
    for (let iteration = 0; iteration < 9; iteration++) {
      const middle = left / 2 + right / 2;
      if (middle === left || middle === right) break;
      const sample = slice(middle);
      if (sample.status !== "resolved") break;
      if (signature(sample) === signature(last)) left = middle;
      else right = middle;
    }
    add({ kind, from: left, to: right, before: last.roots.length, after: current.roots.length });
  }
  return {
    fingerprint: graph2DParameterSpaceFingerprint(document, request), slices,
    branches: trackBranches(slices, interval.max - interval.min), transitions, interval,
    coarsened: count < stepCount + 1, transitionsTruncated,
  };
}
