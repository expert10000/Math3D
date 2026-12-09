import { describe, expect, it } from "vitest";
import { captureSurfaceEvaluatorSettings, graphSurfaceDomain } from "./liveSurfaceDefinition";
import { adaptSurfaceDefinition, resolveSurfaceRevision, surfaceAdapterFingerprint } from "./infrastructure";
import { surfaceDocumentFromLegacyDefinition } from "./surfaceDocumentAdapter";
import { bakeGraphSurface } from "../math/bakeSurface";

describe("Live Surface source generations", () => {
  it("advances identity and preserves the edited rotational profile in the kernel source", () => {
    const tracker = new Map();
    const build = (radius: string) => {
      const input = { id: "rotation", revision: 0, label: "Rotation", representation: "constructed" as const,
        familyId: "rotationalGraph", sourceIds: [], domain: { kind: "parameter" as const, u: { min: 0, max: 2 * Math.PI }, v: { min: -1, max: 1 } },
        settings: captureSurfaceEvaluatorSettings("rotationalGraph", { mode: "formula", rExpr: radius, zExpr: "v" }, {}, { twistEnabled: false, twistTurns: 1 }) };
      return adaptSurfaceDefinition({ ...input, revision: resolveSurfaceRevision(tracker, input.id, surfaceAdapterFingerprint(input)) });
    };
    const before = build("1"), after = build("2");
    expect(after.identity.surfaceRevision).toBe(before.identity.surfaceRevision + 1);
    expect(after.identity.key).not.toBe(before.identity.key);
    expect(JSON.parse(String(after.source.settings?.rotationalProfile)).rExpr).toBe("2");
    expect(surfaceDocumentFromLegacyDefinition(after).source.definition.settings).toEqual(after.source.settings);
    expect(build("2").identity).toEqual(after.identity);
  });

  it("records axis, profile mode, spline and ribbon inputs only on their consuming families", () => {
    const settings = (id: Parameters<typeof captureSurfaceEvaluatorSettings>[0], rExpr = "1") =>
      captureSurfaceEvaluatorSettings(id, { mode: "points", rExpr, pointsText: "0 1 0\n1 2 1", axisOrigin: { x: 1, y: 0, z: 0 } },
        { nurbsWeightsText: "1 2\n2 1" }, { twistEnabled: true, twistTurns: 2 });
    expect(settings("rotationalFreeProfile")).toHaveProperty("rotationalProfile");
    expect(settings("nurbsSurface")).toHaveProperty("splineSettings");
    expect(settings("ribbonRMF")).toMatchObject({ twistEnabled: true, twistTurns: 2 });
    expect(settings("custom", "1")).toEqual(settings("custom", "2"));
    const parametric = adaptSurfaceDefinition({ id: "sphere", revision: 1, label: "Sphere", representation: "parametric", familyId: "sphere",
      expressions: { x: "x", y: "y", z: "z" }, domain: graphSurfaceDomain({ xSpan: 1, ySpan: 1 }), settings: settings("sphere") });
    expect(parametric.source.settings).toEqual(settings("sphere"));
  });

  it("uses the same graph half extents in canonical metadata and baked vertices", () => {
    const spans = { xSpan: 2, ySpan: 3 }, domain = graphSurfaceDomain(spans);
    const baked = bakeGraphSurface({ surfaceId: "graph_custom", graphExpr: "x*x+y*y", domain: spans, resolution: 20, label: "Graph" });
    expect("mesh" in baked).toBe(true);
    if ("mesh" in baked) {
      const positions = baked.mesh.positions;
      expect([positions[0], positions[1]]).toEqual([domain.x.min, domain.y.min]);
      expect([positions[positions.length - 3], positions[positions.length - 2]]).toEqual([domain.x.max, domain.y.max]);
    }
  });
});
