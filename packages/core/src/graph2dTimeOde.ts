import { evaluateGraph2DExpression } from "./graph2dExpression";
import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import type { Graph2DTimeOdeObject } from "./graph2dDocument";
import type { Graph2DSamplePoint, Graph2DSampleSegment, Graph2DSamplingArtifact, Graph2DSamplingDiagnostic } from "./graph2dSampling";
import type { Graph2DViewport } from "./graph2dViewport";

export type Graph2DTimeOdeStop = "time-boundary" | "state-boundary" | "evaluation-failure" |
  "minimum-step" | "step-limit" | "sample-limit" | "deadline";
export type Graph2DTimeOdeDirection = Readonly<{
  stop: Graph2DTimeOdeStop; last: Readonly<{ t: number; x: number }>;
  acceptedSteps: number; rejectedSteps: number; evaluations: number;
}>;
export type Graph2DTimeOdeArtifact = Graph2DSamplingArtifact & Readonly<{
  kind: "time-ode"; seed: Readonly<{ t: number; x: number }>;
  backward: Graph2DTimeOdeDirection | null; forward: Graph2DTimeOdeDirection | null;
}>;
export type Graph2DTimeOdeRequest = Readonly<{
  object: Graph2DTimeOdeObject; variables: Readonly<Record<string, number>>;
  viewport: Graph2DViewport; maxSamples: number; deadlineMs?: number;
  method?: Graph2DTimeOdeMethod;
  tolerance?: number;
}>;
export type Graph2DTimeOdeMethod = "rk4" | "backward-euler";

/** Approximate x(t) in two independently budgeted directions. Screen clipping never changes integration. */
export const sampleGraph2DTimeOde = (request: Graph2DTimeOdeRequest): Graph2DTimeOdeArtifact => {
  const { object, viewport } = request;
  const method = request.method ?? "rk4", epsilon = request.tolerance ?? 1e-6;
  if (!Number.isSafeInteger(request.maxSamples) || request.maxSamples < 1 ||
      !["rk4", "backward-euler"].includes(method) || !Number.isFinite(epsilon) || epsilon < 1e-10 || epsilon > .1)
    throw new TypeError("Invalid time-dependent ODE evaluation budget.");
  const seed = object.seed;
  if (viewport.xScale === "log10" || viewport.yScale === "log10") return {
    samplerVersion: 1, kind: "time-ode", seed, backward: null, forward: null,
    segments: [], samplesEvaluated: 0, converged: false,
    diagnostics: [{ code: "unsupported-scale", count: 1 }],
  };
  const span = object.domain.max - object.domain.min;
  const maxStep = span / 64;
  const implicit = method === "backward-euler";
  const jacobian = implicit ? differentiateGraph2DExpression(object.expression.ast, 1, "x") : null;
  // Step doubling estimates the local error of the chosen base method.
  const divisor = implicit ? 1 : 15;
  const errorPower = implicit ? .5 : .2;
  const evaluationLimit = Math.min(request.maxSamples, 12000);
  // Reserve half for each direction; the forward path may use backward's unspent share.
  const backwardLimit = Math.floor(evaluationLimit / 2);
  const forwardLimit = evaluationLimit - backwardLimit;
  const integrate = (direction: -1 | 1, limit: number) => {
    const points: Graph2DSamplePoint[] = [{ x: seed.t, y: seed.x }];
    const end = direction < 0 ? object.domain.min : object.domain.max;
    let t = seed.t, x = seed.x, step = maxStep / 2;
    let acceptedSteps = 0, rejectedSteps = 0, evaluations = 0;
    let failure: "evaluation-failure" | "sample-limit" | "deadline" | null = null;
    const result = (stop: Graph2DTimeOdeStop) => ({ points,
      status: { stop, last: { t, x }, acceptedSteps, rejectedSteps, evaluations } });
    const evaluate = (atT: number, atX: number, ast = object.expression.ast): number | null => {
      if (request.deadlineMs !== undefined && Date.now() > request.deadlineMs) { failure = "deadline"; return null; }
      if (evaluations >= limit) { failure = "sample-limit"; return null; }
      evaluations += 1;
      const value = evaluateGraph2DExpression(ast,
        { ...request.variables, t: atT, x: atX }, { deadlineMs: request.deadlineMs });
      if (!value.ok || !Number.isFinite(value.value)) {
        failure = request.deadlineMs !== undefined && Date.now() > request.deadlineMs ? "deadline" : "evaluation-failure";
        return null;
      }
      return value.value;
    };
    const rk4 = (atT: number, atX: number, h: number): number | null => {
      const k1 = evaluate(atT, atX); if (k1 === null) return null;
      const k2 = evaluate(atT + h / 2, atX + h * k1 / 2); if (k2 === null) return null;
      const k3 = evaluate(atT + h / 2, atX + h * k2 / 2); if (k3 === null) return null;
      const k4 = evaluate(atT + h, atX + h * k3); if (k4 === null) return null;
      const next = atX + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
      if (!Number.isFinite(next)) { failure = "evaluation-failure"; return null; }
      return next;
    };
    const backwardEuler = (atT: number, atX: number, h: number): number | null => {
      const nextT = atT + h;
      let next = atX;
      for (let iteration = 0; iteration < 10; iteration++) {
        const f = evaluate(nextT, next);
        if (f === null) return null;
        const residual = next - atX - h * f;
        if (Math.abs(residual) <= Math.max(32 * Number.EPSILON, epsilon * 0.01) * (1 + Math.max(Math.abs(atX), Math.abs(next)))) return next;
        const dx = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(next));
        const partial = jacobian?.ok ? evaluate(nextT, next, jacobian.ast) : null;
        if (failure === "sample-limit" || failure === "deadline") return null;
        if (partial === null) failure = null;
        const nearby = partial === null ? evaluate(nextT, next + dx) : null;
        if (partial === null && nearby === null) return null;
        const derivative = partial ?? ((nearby ?? f) - f) / dx;
        const denominator = 1 - h * derivative;
        if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) return null;
        next -= residual / denominator;
        if (!Number.isFinite(next)) return null;
      }
      return null;
    };
    const advance = implicit ? backwardEuler : rk4;
    while (direction * (end - t) > 0) {
      const minimum = Math.max(span * 1e-10, 16 * Number.EPSILON * Math.max(1, Math.abs(t)));
      if (request.deadlineMs !== undefined && Date.now() > request.deadlineMs) return result("deadline");
      if (acceptedSteps >= 384) return result("step-limit");
      if (evaluations + (implicit ? 3 : 12) > limit) return result("sample-limit");
      const distance = Math.abs(end - t);
      if (distance <= minimum) {
        // Floating-point endpoint proximity is a completed time interval.
        return result("time-boundary");
      }
      const h = direction * Math.min(step, distance);
      failure = null;
      const full = advance(t, x, h);
      const half = full === null ? null : advance(t, x, h / 2);
      const fine = half === null ? null : advance(t + h / 2, half, h / 2);
      if (full === null || fine === null) {
        rejectedSteps += 1;
        if (failure === "sample-limit" || failure === "deadline") return result(failure);
        step /= 2;
        if (step < minimum) return result("evaluation-failure");
        continue;
      }
      const error = Math.abs(fine - full) / divisor;
      const tolerance = epsilon * (1 + Math.max(Math.abs(x), Math.abs(fine)));
      if (error > tolerance) {
        rejectedSteps += 1;
        step *= Math.max(0.2, 0.9 * (tolerance / error) ** errorPower);
        if (step < minimum) return result("minimum-step");
        continue;
      }
      const next = implicit ? fine : fine + (fine - full) / divisor;
      if (!Number.isFinite(next)) return result("evaluation-failure");
      if (next < object.stateDomain.min || next > object.stateDomain.max) return result("state-boundary");
      const nextT = t + h;
      if (nextT === t) return result("minimum-step");
      t = nextT; x = next; acceptedSteps += 1;
      points.push({ x: t, y: x });
      step = Math.min(maxStep, step * (error === 0 ? 2 : Math.max(0.5, Math.min(2, 0.9 * (tolerance / error) ** errorPower))));
    }
    return result("time-boundary");
  };
  const backward = integrate(-1, backwardLimit);
  const forward = integrate(1, forwardLimit + backwardLimit - backward.status.evaluations);
  const segments: Graph2DSampleSegment[] = [];
  if (backward.points.length > 1) segments.push({ points: backward.points.slice().reverse(),
    openStart: backward.status.stop !== "time-boundary" && backward.status.stop !== "state-boundary", openEnd: false });
  if (forward.points.length > 1) segments.push({ points: forward.points,
    openStart: false, openEnd: forward.status.stop !== "time-boundary" && forward.status.stop !== "state-boundary" });
  const diagnostics: Graph2DSamplingDiagnostic[] = [];
  for (const stop of [backward.status.stop, forward.status.stop]) {
    if (stop === "evaluation-failure" || stop === "minimum-step") diagnostics.push({ code: "invalid-sample", count: 1 });
    if (stop === "sample-limit" || stop === "step-limit") diagnostics.push({ code: "sample-limit", count: 1 });
    if (stop === "deadline") diagnostics.push({ code: "deadline", count: 1 });
  }
  return { samplerVersion: 1, kind: "time-ode", seed, segments,
    backward: backward.status, forward: forward.status,
    samplesEvaluated: backward.status.evaluations + forward.status.evaluations,
    converged: diagnostics.length === 0, diagnostics };
};
