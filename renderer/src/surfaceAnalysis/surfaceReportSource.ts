import { PARAM_SURFACES_META } from "../surfacePanelShared";
import type { CanonicalSurfaceDefinition } from "./contracts";

export type SurfaceReportFormula = Readonly<{
  lines: readonly { label: string; expression: string }[];
  qualification: "recorded expressions" | "built-in evaluator" | "preset family template" | "unavailable";
  note: string;
}>;

const builtin: Readonly<Record<string, readonly [string, string, string]>> = {
  plane: ["u", "v", "0"],
  sphere: ["sin(v) cos(u)", "sin(v) sin(u)", "cos(v)"],
  cylinder: ["cos(u)", "sin(u)", "v"],
  torus: ["(1.4 + 0.5 cos(v)) cos(u)", "(1.4 + 0.5 cos(v)) sin(u)", "0.5 sin(v)"],
  catenoid: ["cosh(v) cos(u)", "cosh(v) sin(u)", "v"],
  hyperbolicParaboloid: ["u", "v", "u v"],
};

/** Show the represented source, never infer a formula from sampled curvature. */
export function surfaceReportSourceFormula(definition: CanonicalSurfaceDefinition): SurfaceReportFormula {
  const source = definition.source;
  const entries = source.expressions ?? {};
  if (definition.representation === "explicit" && entries.formula)
    return { lines: [{ label: "z(x,y)", expression: entries.formula }], qualification: "recorded expressions",
      note: "The graph expression is recorded by the current Surface definition." };
  if (definition.representation === "implicit" && entries.formula)
    return { lines: [{ label: "F(x,y,z)", expression: `${entries.formula} = ${source.settings?.isoValue ?? 0}` }], qualification: "recorded expressions",
      note: "The level-set equation is recorded by the current Surface definition." };
  if (definition.representation === "weierstrass" && entries.g && entries.phi)
    return { lines: [{ label: "g", expression: entries.g }, { label: "φ", expression: entries.phi }],
      qualification: "recorded expressions", note: "Weierstrass source data; no coordinate parametrization is inferred here." };
  const marker = ["x", "y", "z"].every((axis) => entries[axis] === `preset:${source.familyId}:${axis}`);
  if (definition.representation === "parametric" && marker && builtin[source.familyId])
    return { lines: builtin[source.familyId].map((expression, index) => ({ label: ["x(u,v)", "y(u,v)", "z(u,v)"][index], expression })),
      qualification: "built-in evaluator", note: "Coordinate formula of the named built-in evaluator; the domain below may be a trimmed interval." };
  if (definition.representation === "parametric" && marker) {
    const family = PARAM_SURFACES_META.find((preset) => preset.id === source.familyId);
    if (family) return { lines: [{ label: "σ(u,v)", expression: family.formula }], qualification: "preset family template",
      note: "A family template is shown because this source stores a preset reference, not coordinate expressions or all evaluator settings." };
  }
  if (definition.representation === "parametric" && ["x", "y", "z"].every((axis) => !!entries[axis] && !entries[axis].startsWith("preset:")))
    return { lines: ["x", "y", "z"].map((axis) => ({ label: `${axis}(u,v)`, expression: entries[axis] })),
      qualification: "recorded expressions", note: "These are the expressions recorded by the current Surface definition." };
  return { lines: [], qualification: "unavailable",
    note: definition.representation === "mesh-backed" ? "This source is a Mesh; no smooth coordinate formula is recorded."
      : "No coordinate formula is recorded for this Surface representation. See its source family and settings below." };
}

export function surfaceReportDomainSummary(definition: CanonicalSurfaceDefinition): string {
  const domain = definition.domain;
  const number = (value: number) => Number(value.toPrecision(5));
  const axis = (name: string, min: number, max: number, periodic?: boolean) => `${name} [${number(min)}, ${number(max)}]${periodic ? " · periodic" : ""}`;
  if (domain.kind === "parameter") return `${axis(domain.u.label ?? "u", domain.u.min, domain.u.max, domain.u.periodic)}; ${axis(domain.v.label ?? "v", domain.v.min, domain.v.max, domain.v.periodic)}`;
  if (domain.kind === "graph") return `${axis(domain.x.label ?? "x", domain.x.min, domain.x.max, domain.x.periodic)}; ${axis(domain.y.label ?? "y", domain.y.min, domain.y.max, domain.y.periodic)}`;
  if (domain.kind === "spatial-bounds") return `xyz [${domain.min.join(", ")}] to [${domain.max.join(", ")}]`;
  return `${domain.vertexCount.toLocaleString()} vertices · ${domain.faceCount.toLocaleString()} faces`;
}
