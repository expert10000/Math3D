import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import type { Graph2DDocument, Graph2DExplicitObject, Graph2DParametricObject } from "./graph2dDocument";
import { evaluateGraph2DExpression, parseGraph2DExpression, type Graph2DExpressionAst } from "./graph2dExpression";
import type { SurfaceDocument } from "./surfaceDocument";

type Profile = Graph2DExplicitObject | Graph2DParametricObject;
export type Graph2DProfileJet = {
  position: [number, number];
  tangent: [number, number];
  acceleration: [number, number];
  signedCurvature: number | null;
};

/** Evaluates the planar profile and its first two symbolic derivatives. */
export function graph2DProfileJet(graph: Graph2DDocument, profile: Profile, parameter: number): Graph2DProfileJet | null {
  const variables = Object.fromEntries(graph.source.variables.map(entry => [entry.name, entry.value]));
  return profileJet(profile, parameter, variables);
}

function profileJet(profile: Profile, parameter: number, variables: Record<string, number>): Graph2DProfileJet | null {
  const { min, max, includeMin, includeMax } = profile.domain;
  if (!Number.isFinite(parameter) || parameter < min || parameter > max ||
      parameter === min && !includeMin || parameter === max && !includeMax) return null;
  const variable = profile.kind === "parametric" ? "t" : "x";
  const bindings = { ...variables, [variable]: parameter };
  const read = (ast: Graph2DExpressionAst) => {
    const result = evaluateGraph2DExpression(ast, bindings);
    return result.ok ? result.value + 0 : null;
  };
  const evaluate = (ast: Graph2DExpressionAst) => {
    const first = differentiateGraph2DExpression(ast, 1, variable), second = differentiateGraph2DExpression(ast, 2, variable);
    const position = read(ast), tangent = first.ok ? read(first.ast) : null, acceleration = second.ok ? read(second.ast) : null;
    return position === null || tangent === null || acceleration === null ? null : { position, tangent, acceleration };
  };
  const x = profile.kind === "explicit-cartesian" ? { position: parameter, tangent: 1, acceleration: 0 } : evaluate(profile.xExpression.ast);
  const y = evaluate((profile.kind === "explicit-cartesian" ? profile.expression : profile.yExpression).ast);
  if (!x || !y) return null;
  const speed = Math.hypot(x.tangent, y.tangent);
  const curvature = (x.tangent / speed * y.acceleration - y.tangent / speed * x.acceleration) / speed / speed;
  return { position: [x.position, y.position], tangent: [x.tangent, y.tangent], acceleration: [x.acceleration, y.acceleration],
    signedCurvature: Number.isFinite(curvature) ? curvature : null };
}

export function graph2DProfileClosesSmoothly(graph: Graph2DDocument, profile: Profile) {
  if (profile.kind !== "parametric") return false;
  const { min, max } = profile.domain;
  return closesSmoothly(graph2DProfileJet(graph, profile, min), graph2DProfileJet(graph, profile, max), max - min);
}

export function capturedRevolutionHasPeriodicProfile(document: SurfaceDocument) {
  const { definition, domain, parameters } = document.source;
  if (definition.familyId !== "graph2d.revolution" || definition.settings?.periodicProfile !== true || parameters.parameter !== "t") return false;
  const profileDomain = (domain as { profile?: Profile["domain"] }).profile;
  if (!profileDomain || !Number.isFinite(profileDomain.min) || !Number.isFinite(profileDomain.max) ||
      profileDomain.min >= profileDomain.max || !profileDomain.includeMin || !profileDomain.includeMax) return false;
  const variables = (parameters.variables ?? {}) as Record<string, number>;
  const x = definition.expressions?.x, y = definition.expressions?.y;
  if (!x || !y) return false;
  const scope = ["t", ...Object.keys(variables)];
  const parsedX = parseGraph2DExpression(x, scope), parsedY = parseGraph2DExpression(y, scope);
  if (!parsedX.ok || !parsedY.ok) return false;
  const profile: Graph2DParametricObject = {
    kind: "parametric", id: "profile", label: "Profile", domain: profileDomain,
    xExpression: { source: x, variable: "t", ast: parsedX.ast }, yExpression: { source: y, variable: "t", ast: parsedY.ast },
  };
  const { min, max } = profileDomain;
  return closesSmoothly(profileJet(profile, min, variables), profileJet(profile, max, variables), max - min);
}

function closesSmoothly(start: Graph2DProfileJet | null, end: Graph2DProfileJet | null, span: number) {
  if (!start || !end || start.signedCurvature === null || end.signedCurvature === null) return false;
  const difference = (l: [number, number], r: [number, number]) => Math.hypot(l[0] - r[0], l[1] - r[1]);
  const speed = Math.max(Math.hypot(...start.tangent), Math.hypot(...end.tangent));
  const acceleration = Math.max(Math.hypot(...start.acceleration), Math.hypot(...end.acceleration), speed / span);
  const magnitude = Math.max(Math.hypot(...start.position), Math.hypot(...end.position));
  return difference(start.position, end.position) <= 64 * Number.EPSILON * magnitude + 1e-8 * speed * span &&
    difference(start.tangent, end.tangent) <= 1e-7 * speed &&
    difference(start.acceleration, end.acceleration) <= 1e-7 * acceleration;
}
