import { getGeometryExactSurfacePreset } from "../geometry/exactSurfaceAnalysis";
import { compileExpression } from "../math/expression";
import type { CanonicalSurfaceDefinition } from "./contracts";
import { analyzeExactSurfaceDifferentialPoint, analyzeGraphDifferentialPoint, analyzeParametricDifferentialPoint, type SurfaceDifferentialPoint, type SurfaceDifferentialVec3 } from "./differentialGeometry";

type Input = Readonly<{
  definition: CanonicalSurfaceDefinition;
  parameter: readonly [number, number];
  position: readonly [number, number, number];
  evaluateSaved?: (u: number, v: number) => SurfaceDifferentialVec3;
}>;

const torusRadii = { major: 1.4, minor: 0.5 } as const;
export const BUILT_IN_TORUS_VOLUME = 2 * Math.PI ** 2 * torusRadii.major * torusRadii.minor ** 2;

const exactFamilies = new Set(["plane", "sphere", "cylinder", "saddle", "hyperbolicParaboloid"]);
export const presetMarkerMatches = (definition: CanonicalSurfaceDefinition, family: string) =>
  definition.representation === "parametric" && definition.source.familyId === family &&
  definition.source.expressions?.x === `preset:${family}:x` &&
  definition.source.expressions?.y === `preset:${family}:y` &&
  definition.source.expressions?.z === `preset:${family}:z`;
export const representedNumericPreset = (definition: CanonicalSurfaceDefinition): ((u: number, v: number) => SurfaceDifferentialVec3) | null => {
  if (presetMarkerMatches(definition, "torus")) return (u, v) => {
    const radius = torusRadii.major + torusRadii.minor * Math.cos(v);
    return [radius * Math.cos(u), radius * Math.sin(u), torusRadii.minor * Math.sin(v)];
  };
  if (presetMarkerMatches(definition, "catenoid")) return (u, v) =>
    [Math.cosh(v) * Math.cos(u), Math.cosh(v) * Math.sin(u), v];
  return null;
};
const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const matches = (computed: readonly number[] | null, observed: readonly number[]) =>
  !!computed && computed.every(Number.isFinite) && distance(computed, observed) <= 0.015 * Math.max(1, Math.hypot(...observed));

/** Safe interior starting point when a viewer does not expose positioned field samples. */
export function defaultSurfaceReportProbe(definition: CanonicalSurfaceDefinition, evaluateSaved?: (u: number, v: number) => SurfaceDifferentialVec3) {
  const domain = definition.domain;
  if (domain.kind !== "parameter") return null;
  const u = domain.u.min + (domain.u.max - domain.u.min) * .38;
  const v = domain.v.min + (domain.v.max - domain.v.min) * .43;
  const source = definition.source;
  let position: SurfaceDifferentialVec3 | null = evaluateSaved?.(u, v) ?? null;
  if (!position && exactFamilies.has(source.familyId) && presetMarkerMatches(definition, source.familyId))
    position = getGeometryExactSurfacePreset(source.familyId === "hyperbolicParaboloid" ? "saddle" : source.familyId).evaluate(u, v);
  if (!position) position = representedNumericPreset(definition)?.(u, v) ?? null;
  if (!position && definition.representation === "parametric" && source.expressions &&
      [source.expressions.x, source.expressions.y, source.expressions.z].every((part) => !!part && !part.startsWith("preset:"))) {
    const expressions = [source.expressions.x, source.expressions.y, source.expressions.z].map((part) => compileExpression(part, ["u", "v"]));
    if (expressions.every((part) => !!part.fn)) position = expressions.map((part) => part.fn!({ u, v })) as unknown as SurfaceDifferentialVec3;
  }
  return position?.every(Number.isFinite) ? { parameter: [u, v] as const, position } : null;
}

/** Publishes a local jet only when its evaluator matches the represented viewer point. */
export function evaluateSurfaceReportDifferential(input: Input): SurfaceDifferentialPoint | null {
  const { definition, parameter: [u, v], position } = input;
  if (!Number.isFinite(u) || !Number.isFinite(v) || !position.every(Number.isFinite)) return null;
  const source = definition.source;
  const domain = definition.domain;
  if (exactFamilies.has(source.familyId) && presetMarkerMatches(definition, source.familyId)) {
    const preset = getGeometryExactSurfacePreset(source.familyId === "hyperbolicParaboloid" ? "saddle" : source.familyId);
    const candidate = analyzeExactSurfaceDifferentialPoint({ definition: preset, u, v,
      units: definition.units, orientation: definition.orientation });
    if (matches(candidate.jet?.position ?? null, position)) return candidate;
  }
  if (domain.kind === "graph" && definition.representation === "explicit" && source.expressions?.formula &&
      !source.expressions.formula.startsWith("preset:")) {
    const compiled = compileExpression(source.expressions.formula, ["x", "y"]);
    if (compiled.fn) {
      const evaluate = (x: number, y: number) => compiled.fn!({ x, y });
      if (matches([u, v, evaluate(u, v)], position)) return analyzeGraphDifferentialPoint({
        evaluate, x: u, y: v, domain: { x: domain.x, y: domain.y },
        orientation: definition.orientation, units: definition.units,
      });
    }
  }
  if (domain.kind !== "parameter") return null;
  let evaluate = input.evaluateSaved;
  if (!evaluate) evaluate = representedNumericPreset(definition) ?? undefined;
  if (!evaluate && definition.representation === "parametric" && source.expressions &&
      [source.expressions.x, source.expressions.y, source.expressions.z].every((part) => !!part && !part.startsWith("preset:"))) {
    const expressions = [source.expressions.x, source.expressions.y, source.expressions.z].map((part) => compileExpression(part, ["u", "v"]));
    if (expressions.every((part) => !!part.fn)) evaluate = (uu, vv) => expressions.map((part) => part.fn!({ u: uu, v: vv })) as unknown as SurfaceDifferentialVec3;
  }
  if (!evaluate || !matches(evaluate(u, v), position)) return null;
  return analyzeParametricDifferentialPoint({ evaluate, u, v, domain: { u: domain.u, v: domain.v },
    orientation: definition.orientation, units: definition.units, representation: definition.representation as "parametric" | "spline" | "constructed" | "weierstrass" });
}
