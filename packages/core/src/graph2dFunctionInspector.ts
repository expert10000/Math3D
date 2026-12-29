import {analyzeGraph2DAreaBetweenFunctions} from "./graph2dAreaBetweenFunctions";
import { analyzeGraph2DArcLength } from "./graph2dArcLength";
import { analyzeGraph2DCriticalPoints } from "./graph2dCriticalPoints";
import { analyzeGraph2DLocalDifferential } from "./graph2dDifferential";
import type { Graph2DDocument, Graph2DExplicitObject } from "./graph2dDocument";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { analyzeGraph2DIntegral } from "./graph2dIntegral";
import { analyzeGraph2DIntervals } from "./graph2dIntervals";
import { resolveGraph2DParameterExpressions } from "./graph2dParameterExpressions";

type Interval = Readonly<{ min: number; max: number }>;
type Sample = Readonly<{ x: number; value: number | null }>;
type LimitEstimate = Readonly<{
  status: "estimated" | "possible-divergence" | "unresolved" | "outside-domain";
  value: number | null;
  spread: number | null;
  direction: "positive" | "negative" | null;
  samples: readonly Sample[];
}>;
type Sensitivity = Readonly<{
  name: string;
  value: number | null;
  errorEstimate: number | null;
  method: "centered" | "forward" | "backward";
}>;
type ContinuityState = "consistent-with-continuity" | "possible-removable-discontinuity" |
  "possible-jump" | "possible-unbounded-behavior" | "unresolved";

const limitTolerance = 1e-5;
const limitSamples = 12;

function oneSidedLimit(x: number, direction: -1 | 1, room: number, at: (x: number) => number | null): LimitEstimate {
  const samples: Sample[] = [];
  const result = { value: null, spread: null, direction: null, samples };
  if (room <= 0) return { ...result, status: "outside-domain" };
  let step = Math.min(room / 2, Math.max(1, Math.abs(x)) / 20);
  for (let i = 0; i < limitSamples; i++, step /= 4) {
    const nearby = x + direction * step;
    if (nearby === x || nearby === samples.at(-1)?.x || !Number.isFinite(nearby)) break;
    samples.push({ x: nearby, value: at(nearby) });
  }
  const tail = samples.slice(-4).map(sample => sample.value);
  if (tail.length < 4 || tail.some(value => value === null)) return { ...result, status: "unresolved" };
  const values = tail as number[];
  const last = values[3]!;
  const spread = Math.max(...values.map(value => Math.abs(value - last)));
  if (spread <= limitTolerance * Math.max(1, Math.abs(last)))
    return { ...result, status: "estimated", value: last, spread };
  if (Math.abs(last) > 1e4 && values.every((value, i) => i === 0 ||
      Math.sign(value) === Math.sign(last) && Math.sign(values[i - 1]!) === Math.sign(last) &&
      Math.abs(value) >= 1.8 * Math.abs(values[i - 1]!))) {
    return { ...result, status: "possible-divergence", direction: last > 0 ? "positive" : "negative" };
  }
  return { ...result, status: "unresolved", spread: Number.isFinite(spread) ? spread : null };
}

function continuityAt(value: number | null, left: LimitEstimate, right: LimitEstimate): ContinuityState {
  const availableSides = [left, right].filter(side => side.status !== "outside-domain");
  if (availableSides.some(side => side.status === "possible-divergence")) return "possible-unbounded-behavior";
  if (availableSides.length === 0 || availableSides.some(side => side.status !== "estimated")) return "unresolved";
  const agrees = (first: number, second: number, error: number) =>
    Math.abs(first - second) <= limitTolerance * Math.max(1, Math.abs(first), Math.abs(second)) + error;
  if (left.value !== null && right.value !== null &&
      !agrees(left.value, right.value, (left.spread ?? 0) + (right.spread ?? 0))) return "possible-jump";
  return value !== null && availableSides.every(side => agrees(value, side.value!, side.spread ?? 0))
    ? "consistent-with-continuity" : "possible-removable-discontinuity";
}

function evaluateAt(object: Graph2DExplicitObject, variables: Graph2DDocument["source"]["variables"], x: number) {
  const bindings = Object.fromEntries(variables.map(parameter => [parameter.name, parameter.value]));
  const evaluated = evaluateGraph2DExpression(object.expression.ast, { ...bindings, x });
  return evaluated.ok ? evaluated.value : null;
}

function parameterSensitivities(document: Graph2DDocument, object: Graph2DExplicitObject, x: number, value: number): Sensitivity[] {
  const variables = document.source.variables;
  return variables.filter(parameter => parameter.expression === undefined).map(parameter => {
    const leftRoom = parameter.control ? parameter.value - parameter.control.min : Infinity;
    const rightRoom = parameter.control ? parameter.control.max - parameter.value : Infinity;
    const preferred = Math.max(1, Math.abs(parameter.value)) * 1e-4;
    const centered = Math.min(leftRoom, rightRoom) >= preferred / 8;
    const method = centered ? "centered" : rightRoom >= leftRoom ? "forward" : "backward";
    const step = Math.min(preferred, centered ? Math.min(leftRoom, rightRoom) : Math.max(leftRoom, rightRoom));
    const unavailable = { name: parameter.name, value: null, errorEstimate: null, method } as const;
    if (step <= 0 || parameter.value + step / 2 === parameter.value) return unavailable;
    const sample = (offset: number) => {
      try {
        const bindings = resolveGraph2DParameterExpressions(variables.map(entry => entry === parameter ?
          { ...entry, value: parameter.value + offset } : entry));
        return evaluateAt(object, bindings, x);
      } catch {
        return null;
      }
    };
    const side = (direction: -1 | 1) => {
      const actualStep = parameter.value + direction * step - parameter.value;
      const actualHalfStep = parameter.value + direction * step / 2 - parameter.value;
      if (actualStep === 0 || actualHalfStep === 0 || actualStep === actualHalfStep) return null;
      const far = sample(actualStep), near = sample(actualHalfStep);
      if (far === null || near === null) return null;
      const coarse = (far - value) / actualStep, fine = (near - value) / actualHalfStep;
      const estimate = fine + (fine - coarse) / (actualStep / actualHalfStep - 1);
      return Number.isFinite(estimate) ? { estimate, spread: Math.abs(estimate - fine) } : null;
    };
    const left = method === "forward" ? null : side(-1);
    const right = method === "backward" ? null : side(1);
    if (centered) {
      if (!left || !right) return unavailable;
      const gap = Math.abs(left.estimate - right.estimate);
      const estimate = left.estimate / 2 + right.estimate / 2;
      if (gap > 1e-4 * Math.max(1, Math.abs(estimate))) return unavailable;
      return { name: parameter.name, value: estimate,
        errorEstimate: Math.max(gap / 2, left.spread, right.spread), method };
    }
    const estimate = left ?? right;
    return estimate ? { name: parameter.name, value: estimate.estimate, errorEstimate: estimate.spread, method } : unavailable;
  });
}

/** Point estimates use the current source variables. The temporary probe is never committed. */
export function inspectGraph2DFunctionPoint(document: Graph2DDocument, objectId: string, x: number) {
  const object = document.source.objects.find(item => item.id === objectId);
  if (object?.kind !== "explicit-cartesian" || !Number.isFinite(x) || x < object.domain.min || x > object.domain.max) return null;
  const at = (nearby: number) => evaluateAt(object, document.source.variables, nearby);
  const outsideOpenEndpoint = x === object.domain.min && !object.domain.includeMin || x === object.domain.max && !object.domain.includeMax;
  const value = outsideOpenEndpoint ? null : at(x);
  const differential = analyzeGraph2DLocalDifferential({ ...document,
    selection: { objectId, probe: { objectId, x, y: value ?? 0 } } });
  const left = oneSidedLimit(x, -1, x - object.domain.min, at);
  const right = oneSidedLimit(x, 1, object.domain.max - x, at);
  const curvature = differential?.curvature ?? null;
  const radius = curvature === null ? null : 1 / Math.abs(curvature);
  const slope = differential?.slope ?? null;
  return {
    x, value, differential, radius, angleDegrees: slope === null ? null : Math.atan(slope) * 180 / Math.PI,
    left, right, continuity: continuityAt(value, left, right),
    sensitivities: value === null ? [] : parameterSensitivities(document, object, x, value),
  };
}

export type Graph2DFunctionPointInspection = NonNullable<ReturnType<typeof inspectGraph2DFunctionPoint>>;
export type Graph2DFunctionRangeRequest = Readonly<{ objectId: string; secondObjectId?: string; thirdObjectId?: string } & (
  { mode: "global" } | { mode: "interval" | "region"; interval: Interval }
)>;

/** Global analysis covers the saved domain. Region analysis measures the area against the x-axis. */
export function inspectGraph2DFunctionRange(document: Graph2DDocument, request: Graph2DFunctionRangeRequest) {
  const { objectId, mode } = request;
  const object = document.source.objects.find(item => item.id === objectId);
  if (object?.kind !== "explicit-cartesian") throw new TypeError("Select an explicit Cartesian function.");
  const interval = mode === "global" ? { min: object.domain.min, max: object.domain.max } : request.interval;
  const { min, max } = interval;
  if (!Number.isFinite(max - min) || min >= max || min < object.domain.min || max > object.domain.max) {
    throw new RangeError("Choose finite increasing bounds inside the function’s saved domain.");
  }
  const input = { document, objectId, interval };
  if (mode === "region") {
    if(request.secondObjectId){
      const other=document.source.objects.find(o=>o.id===request.secondObjectId);
      if(other?.kind!=="explicit-cartesian")throw Error("Choose a second function.");
      const third = document.source.objects.find(o => o.id === request.thirdObjectId);
      if (request.thirdObjectId && third?.kind !== "explicit-cartesian") throw Error("Choose a third function.");
      const domains = [other.domain, ...(third?.kind === "explicit-cartesian" ? [third.domain] : [])];
      const overlap = { min: Math.max(min, ...domains.map(domain => domain.min)), max: Math.min(max, ...domains.map(domain => domain.max)) };
      const pair=analyzeGraph2DAreaBetweenFunctions({...input,interval:overlap,requested:interval,secondObjectId:other.id,
        thirdObjectId:request.thirdObjectId,tolerance:1e-6,maxEvaluations:12000});
      return {mode,interval:overlap,pair,area:null,signedArea:null} as const;
    }
    return { mode, interval, pair:null, area: analyzeGraph2DIntegral({ ...input, mode: "absolute" }),
      signedArea: analyzeGraph2DIntegral({ ...input, mode: "signed" }) } as const;
  }
  const critical = analyzeGraph2DCriticalPoints(input);
  return { mode, interval, critical, partitions: analyzeGraph2DIntervals({ ...input, criticalPoints: critical }),
    arcLength: analyzeGraph2DArcLength(input),
    endpoints: {
      left: oneSidedLimit(min, 1, max - min, x => evaluateAt(object, document.source.variables, x)),
      right: oneSidedLimit(max, -1, max - min, x => evaluateAt(object, document.source.variables, x)),
    } } as const;
}

export type Graph2DFunctionRangeInspection = ReturnType<typeof inspectGraph2DFunctionRange>;
