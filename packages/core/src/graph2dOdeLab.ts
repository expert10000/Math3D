import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import { evaluateGraph2DExpression, formatGraph2DExpressionAst, type Graph2DExpressionAst, type Graph2DExpressionNode } from "./graph2dExpression";
import type { Graph2DSamplePoint } from "./graph2dSampling";
import { sampleGraph2DTimeOde, type Graph2DTimeOdeArtifact } from "./graph2dTimeOde";
import { analyzeGraph2DTimeOdeEvents, type Graph2DTimeOdeEventDirection, type Graph2DTimeOdeEvents } from "./graph2dTimeOdeEvents";
import { scientificVelocityUnit } from "./scientificDatasetCoordinates";
import { createVectorField3DDocument, defaultVectorField3DWorkspace, vectorField3DExpression,
  type VectorField3DAxis, type VectorField3DSource } from "./vectorField3DDocument";

export type Graph2DOdeLabRequest = {
  objectId: string;
  tolerance: number;
  level: number;
  direction: Graph2DTimeOdeEventDirection;
  maxEvaluations?: number;
  budgetScope?: "per-pass" | "total";
  maxEvents?: number;
};
export type Graph2DOdeLabResult = {
  fingerprint: string;
  rk4: Graph2DTimeOdeArtifact;
  backwardEuler: Graph2DTimeOdeArtifact;
  comparison: { interval: { min: number; max: number }; maximumDifference: number; observations: number } | null;
  decay: { fastestTime: number; spanRatio: number; samples: number } | null;
  events: Graph2DTimeOdeEvents;
  work: { scope: "per-pass" | "total"; limit: number; total: number;
    rk4: number; backwardEuler: number; events: number; decay: number };
};

export function graph2DOdeLabFingerprint(document: Graph2DDocument, request: Graph2DOdeLabRequest): string {
  return structuralHash({ documentId: document.identity.id, structuralHash: document.identity.structuralHash, request });
}

function trajectory(artifact: Graph2DTimeOdeArtifact): Graph2DSamplePoint[] {
  const points = new Map<number, Graph2DSamplePoint>([[artifact.seed.t, { x: artifact.seed.t, y: artifact.seed.x }]]);
  for (const segment of artifact.segments) for (const point of segment.points) points.set(point.x, point);
  return [...points.values()].sort((a, b) => a.x - b.x);
}

function interpolate(points: readonly Graph2DSamplePoint[], time: number): number {
  let low = 0, high = points.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (points[middle].x <= time) low = middle;
    else high = middle;
  }
  const a = points[low], b = points[high];
  if (a.x === b.x) return a.y;
  const weight = (time - a.x) / (b.x - a.x);
  return a.y * (1 - weight) + b.y * weight;
}

/** Compare two integrations of one authored IVP. The difference is not a certified error estimate. */
export function analyzeGraph2DOdeLab(document: Graph2DDocument, request: Graph2DOdeLabRequest): Graph2DOdeLabResult {
  const object = document.source.objects.find(item => item.id === request.objectId);
  if (object?.kind !== "time-ode") throw new TypeError("Select a time-dependent ODE in Graphs.");
  if (!Number.isFinite(request.level)) throw new TypeError("Enter a finite event level.");
  const maxEvaluations = request.maxEvaluations ?? 12000;
  const scope = request.budgetScope ?? "per-pass";
  const minimum = scope === "total" ? 3 : 1;
  if ((scope !== "total" && scope !== "per-pass") || !Number.isSafeInteger(maxEvaluations) ||
      maxEvaluations < minimum || maxEvaluations > 12000)
    throw new RangeError(`Choose a work budget from ${minimum} to 12,000 evaluations.`);
  const maxEvents = request.maxEvents ?? 32;
  if (!Number.isSafeInteger(maxEvents) || maxEvents < 1 || maxEvents > 32)
    throw new RangeError("Choose an event limit from 1 to 32.");
  const variables = Object.fromEntries(document.source.variables.map(item => [item.name, item.value]));
  const viewport = { ...document.display.viewport, xScale: undefined, yScale: undefined };
  // Keep the existing per-pass API. The interactive total cap reserves a small
  // derivative budget and shares the remainder between the three integrations.
  const integrationBudget = scope === "total" ? maxEvaluations - Math.min(128, Math.floor(maxEvaluations / 20)) : 3 * maxEvaluations;
  const solverLimit = Math.floor(integrationBudget / 3), eventBudget = integrationBudget - 2 * solverLimit;
  const solver = { object, variables, viewport, maxSamples: solverLimit, tolerance: request.tolerance };
  const rk4 = sampleGraph2DTimeOde(solver);
  const backwardEuler = sampleGraph2DTimeOde({ ...solver, method: "backward-euler" });
  const events = analyzeGraph2DTimeOdeEvents({ document, objectId: object.id, interval: object.domain,
    level: request.level, direction: request.direction, maxEvaluations: eventBudget, maxEvents });
  const integrationWork = rk4.samplesEvaluated + backwardEuler.samplesEvaluated + events.evaluations;
  const decayBudget = scope === "total" ? maxEvaluations - integrationWork : maxEvaluations;
  const explicit = trajectory(rk4), implicit = trajectory(backwardEuler);
  const min = Math.max(explicit[0].x, implicit[0].x), max = Math.min(explicit.at(-1)!.x, implicit.at(-1)!.x);
  const observations = 129;
  let comparison: Graph2DOdeLabResult["comparison"] = null;
  if (min < max) {
    let maximumDifference = 0;
    for (let index = 0; index < observations; index++) {
      const time = min + (max - min) * index / (observations - 1);
      maximumDifference = Math.max(maximumDifference, Math.abs(interpolate(explicit, time) - interpolate(implicit, time)));
    }
    if (Number.isFinite(maximumDifference)) comparison = { interval: { min, max }, maximumDifference, observations };
  }
  const derived = differentiateGraph2DExpression(object.expression.ast, 1, "x");
  let fastest = 0, samples = 0, evaluations = 0;
  const path = explicit.length >= implicit.length ? explicit : implicit;
  if (path.length > 1) for (const point of path.filter((_, index) => index % Math.ceil(path.length / 64) === 0)) {
    if (evaluations >= decayBudget) break;
    const scope = { ...variables, t: point.x, x: point.y };
    const analytic = derived.ok ? evaluateGraph2DExpression(derived.ast, scope) : null;
    if (derived.ok) evaluations++;
    let partial = analytic?.ok ? analytic.value : NaN;
    if (!Number.isFinite(partial)) {
      if (evaluations + 2 > decayBudget) break;
      evaluations += 2;
      const h = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(point.y));
      const lo = evaluateGraph2DExpression(object.expression.ast, { ...scope, x: point.y - h });
      const hi = evaluateGraph2DExpression(object.expression.ast, { ...scope, x: point.y + h });
      partial = lo.ok && hi.ok ? (hi.value - lo.value) / (2 * h) : NaN;
    }
    if (Number.isFinite(partial)) { samples++; fastest = Math.max(fastest, -partial); }
  }
  const observedSpan = path.at(-1)!.x - path[0].x;
  const decay = fastest > 0 && Number.isFinite(1 / fastest) && Number.isFinite(observedSpan * fastest)
    ? { fastestTime: 1 / fastest, spanRatio: observedSpan * fastest, samples } : null;
  return { fingerprint: graph2DOdeLabFingerprint(document, request), rk4, backwardEuler, comparison, decay, events,
    work: { scope, limit: maxEvaluations, total: integrationWork + evaluations,
      rk4: rk4.samplesEvaluated, backwardEuler: backwardEuler.samplesEvaluated, events: events.evaluations, decay: evaluations } };
}

const axis = (role: VectorField3DAxis["role"], label: string, min: number, max: number, unit = "1"): VectorField3DAxis =>
  ({ role, label, min, max, unit: unit.trim() || "1" });
const display: VectorField3DSource["display"] = { density: [7, 7, 7], maxGlyphs: 512, magnitudeScale: 1, colorBy: "speed" };
const solver: VectorField3DSource["solver"] = { method: "rk45", absoluteTolerance: 1e-6,
  relativeTolerance: 1e-6, maxSteps: 10000, maxTime: 20 };

function substitute(ast: Graph2DExpressionAst, variables: Readonly<Record<string, number>>, liftedTime: boolean) {
  const bind = (node: Graph2DExpressionNode): Graph2DExpressionNode => {
    switch (node.kind) {
      case "symbol": {
        if (liftedTime && node.name === "t") return { ...node, name: "z" };
        if (node.name === "x" || (!liftedTime && node.name === "y") || !Object.hasOwn(variables, node.name)) return node;
        const value = variables[node.name];
        const number = { kind: "number" as const, span: node.span, value: Math.abs(value) };
        return value < 0 ? { kind: "unary", operator: "-", operand: number, span: node.span } : number;
      }
      case "unary": return { ...node, operand: bind(node.operand) };
      case "binary": return { ...node, left: bind(node.left), right: bind(node.right) };
      case "call": return { ...node, argument: bind(node.argument),...(node.secondArgument?{secondArgument:bind(node.secondArgument)}:{}) };
      default: return node;
    }
  };
  return formatGraph2DExpressionAst({ ...ast, root: bind(ast.root) });
}

/** Place the current analytic definition and initial conditions into the native 3D field engine. */
export function liftGraph2DDynamics(document: Graph2DDocument, objectId: string) {
  const object = document.source.objects.find(item => item.id === objectId);
  if (object?.kind !== "phase-portrait" && object?.kind !== "time-ode")
    throw new TypeError("Select a phase portrait or time-dependent ODE.");
  const variables = Object.fromEntries(document.source.variables.map(item => [item.name, item.value]));
  const time = (object.kind === "time-ode" ? document.display.axes.axisLabels?.xUnit : object.fieldUnits?.time)?.trim() || "1";
  const coordinates: VectorField3DSource["axes"] = object.kind === "phase-portrait"
    ? [axis("x", "x", object.domain.min, object.domain.max, object.fieldUnits?.x),
      axis("y", "y", object.yDomain.min, object.yDomain.max, object.fieldUnits?.y), axis("z", "z", -1, 1, object.fieldUnits?.x)]
    : [axis("x", "State x", object.stateDomain.min, object.stateDomain.max, document.display.axes.axisLabels?.yUnit),
      axis("y", "Auxiliary y", -1, 1), axis("z", "Time t", object.domain.min, object.domain.max, time)];
  // The field solver measures arc length in one coordinate unit. With mixed dimensions,
  // embed each numeric coordinate as a dimensionless count of its original unit.
  const numericAxis = (entry: VectorField3DAxis): VectorField3DAxis => entry.unit === "1" ? entry :
    { ...entry, label: `${entry.label} (${entry.unit})`, unit: "1" };
  const axes: VectorField3DSource["axes"] = coordinates.every(entry => entry.unit === coordinates[0].unit)
    ? coordinates : [numericAxis(coordinates[0]), numericAxis(coordinates[1]), numericAxis(coordinates[2])];
  const formulas = object.kind === "phase-portrait"
    ? [substitute(object.xDerivative.ast, variables, false), substitute(object.yDerivative.ast, variables, false), "0"]
    : [substitute(object.expression.ast, variables, true), "0", "1"];
  const component = (index: 0 | 1 | 2) => vectorField3DExpression(formulas[index],
    scientificVelocityUnit(axes[index].unit, time));
  const seeds: VectorField3DSource["seeds"] = object.kind === "phase-portrait"
    ? object.seeds.map((seed, index) => ({ id: `seed_${index + 1}`, position: [seed.x, seed.y, 0] }))
    : [{ id: "seed_1", position: [object.seed.x, 0, object.seed.t] }];
  const maxTime = object.kind === "phase-portrait" ? object.timeSpan : object.domain.max - object.domain.min;
  const source: VectorField3DSource = { field: { kind: "expressions", components: [component(0), component(1), component(2)] }, axes,
    seeds, timeUnit: time, display, solver: { ...solver, maxTime: Math.min(maxTime, 1e6) } };
  return createVectorField3DDocument(source, {
    stableKey: { graphDocumentId: document.identity.id, graphObjectId: object.id, sourceHash: document.identity.structuralHash },
    title: `${object.label} · Graph dynamics`.slice(0, 160).trimEnd(),
    workspace: { ...defaultVectorField3DWorkspace(source), selectedLayer: "trajectories" },
  });
}

export function createLorenzDynamicsLab() {
  const unit = scientificVelocityUnit("1", "1");
  const source: VectorField3DSource = {
    axes: [axis("x", "x", -25, 25), axis("y", "y", -35, 35), axis("z", "z", -5, 55)],
    timeUnit: "1",
    field: { kind: "expressions", components: [vectorField3DExpression("10*(y-x)", unit),
      vectorField3DExpression("x*(28-z)-y", unit), vectorField3DExpression("x*y-(8/3)*z", unit)] },
    seeds: [{ id: "seed_1", position: [1, 1, 1] }, { id: "seed_2", position: [1.01, 1, 1] }],
    display, solver,
  };
  return createVectorField3DDocument(source, { title: "Lorenz system", stableKey: "ode-lab-lorenz",
    workspace: { ...defaultVectorField3DWorkspace(source), selectedLayer: "trajectories" } });
}
