import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import type { Graph2DDomain, Graph2DParametricObject } from "./graph2dDocument";
import { evaluateGraph2DExpression, type Graph2DExpressionAst } from "./graph2dExpression";
import { graph2DExpressionPossibleDomainBoundary } from "./graph2dInterval";

export type ParametricPoint = Readonly<{ x: number; y: number }>;
export type ParametricJetOrder = 1 | 2 | 3 | 4 | 5;
export type ParametricJet = Readonly<{ order: ParametricJetOrder; value: ParametricPoint | null;
  method: "symbolic-rules" | "finite-difference" | "unavailable"; estimatedError: number | null;
  step: number | null; diagnostic: string | null }>;
export const parametricSubtract = (a: ParametricPoint, b: ParametricPoint): ParametricPoint => ({ x: a.x - b.x, y: a.y - b.y });
export const parametricDot = (a: ParametricPoint, b: ParametricPoint): number => a.x*b.x + a.y*b.y;
export const parametricDet = (a: ParametricPoint, b: ParametricPoint): number => a.x*b.y - a.y*b.x;
export const parametricNorm = (a: ParametricPoint): number => Math.hypot(a.x, a.y);
export const parametricScale = (a: ParametricPoint, k: number): ParametricPoint => ({ x: a.x*k, y: a.y*k });
const finitePoint = (p: ParametricPoint): boolean => Number.isFinite(p.x) && Number.isFinite(p.y);
const admitted = (domain: Graph2DDomain, t: number): boolean => Number.isFinite(t) &&
  t >= domain.min && t <= domain.max && (t !== domain.min || domain.includeMin) && (t !== domain.max || domain.includeMax);
const unavailable = (order: ParametricJetOrder, diagnostic: string): ParametricJet => ({ order, value: null,
  method: "unavailable", estimatedError: null, step: null, diagnostic });

/** A scan shares one evaluator across discovery/refinement. Each raw coordinate or derivative AST evaluation costs one unit.
 * Symbolic-rule results are binary64 observations, not exact or certified derivatives. Finite-difference errors are estimates. */
export function createBoundedParametricEvaluator(input: Readonly<{ object: Graph2DParametricObject;
  variables?: Readonly<Record<string, number>>; interval: Graph2DDomain; maxEvaluations: number; signal?: AbortSignal }>) {
  const { object, interval, maxEvaluations, signal } = input, variables = { ...input.variables };
  const span = interval.max - interval.min;
  if (!Number.isFinite(span) || span <= 0 || interval.min < object.domain.min || interval.max > object.domain.max ||
      interval.min === object.domain.min && interval.includeMin && !object.domain.includeMin ||
      interval.max === object.domain.max && interval.includeMax && !object.domain.includeMax ||
      !Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > 12000)
    throw new RangeError("Invalid bounded parametric evaluator request.");
  const original = [object.xExpression.ast, object.yExpression.ast] as const;
  const plans: (readonly [Graph2DExpressionAst, Graph2DExpressionAst] | null)[] = [original];
  for (let k=1; k<=5; k++) {
    const prior = plans[k-1];
    const x = prior && differentiateGraph2DExpression(prior[0], 1, "t");
    const y = prior && differentiateGraph2DExpression(prior[1], 1, "t");
    plans.push(x?.ok && y?.ok ? [x.ast, y.ast] : null);
  }
  let rawEvaluations = 0, stageCeiling = maxEvaluations, stoppedBy: "evaluation-limit" | "stage-limit" | "cancelled" | null = null;
  const points = new Map<number, ParametricPoint | null>();
  const jets = new Map<number, Map<ParametricJetOrder, ParametricJet>>();
  const canEvaluate = () => {
    if (signal?.aborted) { stoppedBy = "cancelled"; return false; }
    if (rawEvaluations >= maxEvaluations) { stoppedBy = "evaluation-limit"; return false; }
    if (rawEvaluations >= stageCeiling) { stoppedBy = "stage-limit"; return false; }
    return true;
  };
  const safe = (lo: number, hi: number) => lo <= hi && admitted(interval, lo) && admitted(interval, hi) &&
    !original.some(ast => graph2DExpressionPossibleDomainBoundary(ast, [lo, hi], variables, "t"));
  const evaluate = (ast: Graph2DExpressionAst, t: number) => {
    if (!canEvaluate()) return null;
    rawEvaluations++;
    const result = evaluateGraph2DExpression(ast, { ...variables, t });
    return result.ok && Number.isFinite(result.value) ? result.value : null;
  };
  const pair = (asts: readonly [Graph2DExpressionAst, Graph2DExpressionAst], t: number): ParametricPoint | null => {
    const x = evaluate(asts[0], t), y = evaluate(asts[1], t);
    return x === null || y === null ? null : { x, y };
  };
  const point = (t: number): ParametricPoint | null => {
    if (signal?.aborted) { stoppedBy = "cancelled"; return null; }
    if (!admitted(interval, t)) return null;
    if (points.has(t)) return points.get(t)!;
    const value = pair(original, t);
    // A temporary stage cap is not a permanent unavailable source value.
    if(stoppedBy!=="stage-limit")points.set(t, value);
    return value;
  };
  // One-sided order-two stencils are compared on *both* sides, guarding against
  // cancellation of corners by central differences. Endpoints intentionally have no fallback.
  const weights = { 1: [-3/2, 2, -1/2], 2: [2, -5, 4, -1], 3: [-5/2, 9, -12, 7, -3/2] } as const;
  const numerical = (t: number, order: ParametricJetOrder): ParametricJet => {
    // Higher orders intentionally require checked symbolic plans.
    if (order > 3) return unavailable(order, "higher-order-symbolic-plan-unavailable");
    const coefficients = weights[order as 1 | 2 | 3], width = coefficients.length - 1;
    const h = Math.min(span * .002, (t-interval.min)/(width+1), (interval.max-t)/(width+1));
    if (!(h > 32*Number.EPSILON*Math.max(Math.abs(t), span)) || !safe(t-width*h, t+width*h))
      return unavailable(order, "invalid-neighborhood");
    const anchor = point(t);
    if (!anchor) return unavailable(order, "undefined-point");
    const side = (step: number, direction: -1 | 1) => {
      let x=0, y=0, magnitude=parametricNorm(anchor);
      for (let i=1; i<=width; i++) {
        const p=point(t+direction*i*step);
        if (!p) return null;
        x+=coefficients[i]!*(p.x-anchor.x); y+=coefficients[i]!*(p.y-anchor.y);
        magnitude=Math.max(magnitude,parametricNorm(p));
      }
      const value=parametricScale({x,y}, 1/(direction*step)**order);
      return finitePoint(value) ? { value, roundoff: 64*Number.EPSILON*magnitude/step**order } : null;
    };
    const a=side(h,-1), b=side(h,1), c=side(h/2,-1), d=side(h/2,1);
    if (!a || !b || !c || !d) return unavailable(order, "invalid-neighborhood");
    const value={x:(c.value.x+d.value.x)/2,y:(c.value.y+d.value.y)/2};
    const mismatch=parametricNorm(parametricSubtract(c.value,d.value));
    const coarseMismatch=parametricNorm(parametricSubtract(a.value,b.value));
    const error=Math.max(mismatch, parametricNorm(parametricSubtract(a.value,c.value)),
      parametricNorm(parametricSubtract(b.value,d.value)), c.roundoff,d.roundoff);
    if (!Number.isFinite(error) || !finitePoint(value) || error > 1e-4*Math.max(1,parametricNorm(value)) ||
      mismatch > 1e-7*Math.max(1,parametricNorm(value)) && mismatch > .75*coarseMismatch)
      return unavailable(order, "derivative-disagreement");
    return { order, value, method: "finite-difference", estimatedError: error, step: h/2, diagnostic: null };
  };
  const jet = (t: number, order: ParametricJetOrder): ParametricJet => {
    if (signal?.aborted) { stoppedBy="cancelled"; return unavailable(order,"cancelled"); }
    let cache=jets.get(t);
    if (!cache) { cache=new Map(); jets.set(t,cache); }
    const prior=cache.get(order); if (prior) return prior;
    let result: ParametricJet;
    const p=point(t), plan=plans[order];
    if (!p || !safe(t,t)) result=unavailable(order,"undefined-or-domain-boundary");
    else if (plan) {
      const value=pair(plan,t);
      // This is a roundoff indicator, not a propagated bound for arbitrary ASTs.
      result=value && finitePoint(value) ? {order,value,method:"symbolic-rules",
        estimatedError: 64*Number.EPSILON*parametricNorm(value),step:null,diagnostic:null} : numerical(t,order);
    } else result=numerical(t,order);
    if(stoppedBy!=="stage-limit")cache.set(order,result); return result;
  };
  return { interval, span, point, jet, domainIsSafe: safe,
    setStageCeiling(ceiling:number) {
      if(!Number.isSafeInteger(ceiling)||ceiling<rawEvaluations||ceiling>maxEvaluations)throw new RangeError("Invalid stage ceiling.");
      stageCeiling=ceiling;if(stoppedBy==="stage-limit")stoppedBy=null;
    },
    get rawEvaluations() { return rawEvaluations; }, get remaining() { return maxEvaluations-rawEvaluations; },
    get stoppedBy() { return stoppedBy; }, get cancelled() { return signal?.aborted === true; } };
}
export type BoundedParametricEvaluator = ReturnType<typeof createBoundedParametricEvaluator>;
