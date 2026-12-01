import { describe, expect, it } from "vitest";
import { buildGeometryConstructionLineageAtlas, geometryAtlasDownstream, geometryAtlasImpactView,
  geometryAtlasNeighborhood, geometryAtlasRevisionComparison, type GeometryAtlasInput } from "./constructionLineageAtlas";

const scene: GeometryAtlasInput = {
  nodes: [
    { id: "object:torus", label: "Torus", kind: "geometry-object", status: "valid", objectId: "torus" },
    { id: "operation:torus:offset", label: "Offset", kind: "operation", status: "valid", objectId: "torus" },
    { id: "derived:section", label: "Section curve", kind: "derived-line", status: "frozen", objectId: "torus" },
  ],
  edges: [
    { sourceId: "object:torus", targetId: "operation:torus:offset", relation: "operation-input" },
    { sourceId: "operation:torus:offset", targetId: "derived:section", relation: "derived-from" },
    { sourceId: "scene", targetId: "object:torus", relation: "contains" },
  ],
  revisions: { torus: 4 },
  history: { torus: [{ label: "Change major radius", revisionCause: "parameter", changeSummary: "radius 2 → 3",
    beforeSummary: "major radius 2", afterSummary: "major radius 3" }] },
  products: [{ id: "wire", name: "Wireframe", sourceId: "torus", sourceRevision: 3, status: "stale", operation: "wireframe" }],
  analyses: [{ id: "area", name: "Saved area", sourceId: "torus", sourceRevision: 3, lifecycle: "saved", method: "analytic area" }],
  meshRelations: [{
    id: "mesh-link", sourceId: "torus", meshId: "mesh-1", role: "saved-derived-mesh",
    sourceRevision: 3, status: "current", ephemeral: false, preset: "Fine analysis",
  }],
};

describe("Construction and Lineage Atlas projection", () => {
  it("shows a real construction chain and revision history without scene-containment noise", () => {
    const model = buildGeometryConstructionLineageAtlas(scene);
    expect(model.nodes.map((node) => node.lane)).toEqual(["source", "operation", "derived", "derived", "analysis", "mesh"]);
    expect(model.edges.some((edge) => edge.relation === "contains")).toBe(false);
    expect(model.byId.get("object:torus")?.history?.[0]).toMatchObject({ cause: "parameter", label: "Change major radius" });
    const around = geometryAtlasNeighborhood(model, "operation:torus:offset", 2, 60);
    expect(around.nodes.map((node) => node.id)).toContain("derived:section");
    expect(around.nodes.map((node) => node.id)).toContain("object:torus");
    expect(model.byId.get("derived:section")?.status).toBe("frozen");
  });

  it("marks saved analysis, derived product and Mesh handoff stale against the source revision", () => {
    const model = buildGeometryConstructionLineageAtlas(scene);
    for (const id of ["product:wire", "saved-analysis:area", "mesh-relation:mesh-link"]) {
      expect(model.byId.get(id)?.status).toBe("stale");
      expect(model.byId.get(id)?.reason).toContain("source revision 3 → 4");
    }
    expect(model.byId.get("mesh-relation:mesh-link")).toMatchObject({
      relationId: "mesh-link", objectId: "mesh-1", sourceRevision: 3, currentRevision: 4,
    });
  });

  it("labels computed viewport metrics as tessellated evidence", () => {
    const model = buildGeometryConstructionLineageAtlas({
      ...scene,
      nodes: [...scene.nodes, { id: "analysis:torus:area", label: "Area: 12", kind: "analysis", status: "valid" }],
      edges: [...scene.edges, { sourceId: "object:torus", targetId: "analysis:torus:area", relation: "analyzes" }],
    });
    expect(model.byId.get("analysis:torus:area")?.kind).toBe("tessellated display metric");
    expect(model.byId.get("saved-analysis:area")?.kind).toBe("analytic area");
  });

  it("excludes ephemeral display tessellation and bounds large neighborhoods", () => {
    const model = buildGeometryConstructionLineageAtlas({
      ...scene,
      meshRelations: [...scene.meshRelations, { ...scene.meshRelations[0], id: "display", ephemeral: true }],
    });
    expect(model.byId.has("mesh-relation:display")).toBe(false);
    const around = geometryAtlasNeighborhood(model, "object:torus", 4, 3);
    expect(around.nodes).toHaveLength(3);
    expect(around.hiddenCount).toBeGreaterThan(0);
    expect(around.edges.every((edge) => around.nodes.some((node) => node.id === edge.sourceId)
      && around.nodes.some((node) => node.id === edge.targetId))).toBe(true);
  });

  it("keeps a thousand-object scene bounded while search reaches a distant object", () => {
    const nodes = Array.from({ length: 1_000 }, (_, index) => ({
      id: `object:${index}`, label: `Object ${index}`, kind: "geometry-object", status: "valid",
    }));
    const edges = nodes.slice(1).map((node) => ({ sourceId: "object:0", targetId: node.id, relation: "derived-from" }));
    const model = buildGeometryConstructionLineageAtlas({
      ...scene, nodes, edges, products: [], analyses: [], meshRelations: [],
    });
    const visible = geometryAtlasNeighborhood(model, "object:0", 2, 60);
    expect(visible.nodes).toHaveLength(60);
    expect(visible.hiddenCount).toBe(940);
    expect(geometryAtlasNeighborhood(model, null, 0, 60, "Object 999").nodes.map((node) => node.id))
      .toEqual(["object:999"]);
    expect(geometryAtlasNeighborhood(model, "object:999", 2, 1).nodes[0]?.id).toBe("object:999");
  });

  it("traces downstream results through multiple operations without treating current results as stale", () => {
    const model = buildGeometryConstructionLineageAtlas(scene);
    const affected = geometryAtlasDownstream(model, "object:torus");
    expect(affected).toEqual(new Set([
      "operation:torus:offset", "derived:section", "product:wire", "saved-analysis:area", "mesh-relation:mesh-link",
    ]));
    expect(affected.has("object:torus")).toBe(false);
    const view = geometryAtlasImpactView(model, "object:torus", 3);
    expect(view.nodes).toHaveLength(3);
    expect(view.hiddenCount).toBe(3);
    expect(model.byId.get("operation:torus:offset")?.status).toBe("current");
    expect(geometryAtlasImpactView(model, "object:torus", 60, "mesh").nodes.map((node) => node.id))
      .toEqual(["mesh-relation:mesh-link"]);
  });

  it("reaches a long directed chain and stops safely at a cycle", () => {
    const operations = Array.from({ length: 12 }, (_, index) => ({
      id: `operation:torus:${index}`, label: `Step ${index}`, kind: "operation", status: "valid", objectId: "torus",
    }));
    const edges = operations.map((node, index) => ({
      sourceId: index ? operations[index - 1].id : "object:torus", targetId: node.id, relation: "next",
    }));
    const model = buildGeometryConstructionLineageAtlas({
      ...scene, nodes: [scene.nodes[0], ...operations],
      edges: [...edges, { sourceId: operations[11].id, targetId: operations[0].id, relation: "cycle" }],
      products: [], analyses: [], meshRelations: [],
    });
    expect(geometryAtlasDownstream(model, "object:torus").size).toBe(12);
    expect(geometryAtlasImpactView(model, "object:torus", 60).nodes).toHaveLength(13);
  });

  it("compares a saved result's recorded revision with the source and retained edit evidence", () => {
    const model = buildGeometryConstructionLineageAtlas(scene);
    expect(geometryAtlasRevisionComparison(model, "mesh-relation:mesh-link")).toMatchObject({
      recordedRevision: 3, currentRevision: 4,
      latestEdit: { cause: "parameter", beforeSummary: "major radius 2", afterSummary: "major radius 3" },
    });
    expect(geometryAtlasRevisionComparison(model, "object:torus")?.recordedRevision).toBeNull();
  });
});
