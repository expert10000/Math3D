import { describe, expect, it } from "vitest";
import { DEFAULT_TOPOLOGY_PRESET_ID, matchesTopologyPresetDiagram, TOPOLOGY_PRESET_BY_ID } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";
import { regenerateBoundaryWordsInPlace } from "./editorTools";
import { migrateTopologyDocument } from "./documentFormat";

describe("shipped Topology constructions", () => {
  it.each([
    ["dunce_cap", ["Z", "Z/3Z", "0"], [1, 0, 0], null],
    ["dunce_map", ["Z", "0", "0"], [1, 0, 0], null],
    ["cone", ["Z", "0", "0"], [1, 0, 0], "Disk (orientable genus 0, boundary 1)"],
    ["sphere_boundary_contraction", ["Z", "0", "Z"], [1, 0, 1], "Sphere (orientable genus 0)"],
    ["suspension", ["Z", "0", "Z"], [1, 0, 1], "Sphere (orientable genus 0)"],
  ] as const)("checks the advertised mathematics of %s", (id, integer, mod2, classification) => {
    const diagram = TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
    const result = buildQuotientPipeline(diagram);
    expect(result.homology.status).toBe("exact");
    expect(result.homology.value?.integer.groups.map((group) => group.notation)).toEqual(integer);
    expect(result.homology.value?.mod2.groups.map((group) => group.dimension)).toEqual(mod2);
    expect(result.cellularBoundaryOperators.value?.chainCondition.holds).toBe(true);
    expect(result.algebraicConsistency.value?.holds).toBe(true);
    expect(result.surfaceClassification.value?.classification?.label ?? null).toBe(classification);
    regenerateBoundaryWordsInPlace(diagram);
    expect(buildQuotientPipeline(diagram).homology.value).toEqual(result.homology.value);
  });

  it("starts with the contractible dunce cap and names the degree-three Moore space explicitly", () => {
    expect(DEFAULT_TOPOLOGY_PRESET_ID).toBe("dunce_map");
    expect(TOPOLOGY_PRESET_BY_ID.get("dunce_cap")!.label).toContain("Moore");
  });

  it.each(["cone", "suspension", "sphere_boundary_contraction"])("realizes every source triangle and its oriented edges for %s", (id) => {
    const result = buildQuotientPipeline(TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram());
    const realization = result.realizations[0]!;
    expect(realization.kind).toBe("embedded");
    expect(realization.faceRealizationMesh).toHaveLength(result.quotient.faces.length);
    for (const face of result.quotient.faces) {
      const mesh = realization.faceRealizationMesh.find((entry) => entry.faceId === face.id)!;
      const boundary = result.quotient.attachmentMap[face.attachmentId]!.boundary;
      expect(mesh.triangles).toEqual([[0, 1, 2]]);
      boundary.forEach(({ edgeId, direction }, side) => {
        const curve = realization.edgeCurves[edgeId]!;
        expect(mesh.vertices[side]).toEqual(curve[direction === 1 ? 0 : 1]);
        expect(mesh.vertices[(side + 1) % 3]).toEqual(curve[direction === 1 ? 1 : 0]);
      });
    }
  });

  it("withholds the cylinder model after ungluing its sides and restores it with the original source", () => {
    const original = TOPOLOGY_PRESET_BY_ID.get("cylinder")!.buildDiagram();
    const edited = structuredClone(original);
    edited.edgePairings = {};
    edited.edgeLabels = { e0: "a", e1: "b", e2: "c", e3: "d" };
    regenerateBoundaryWordsInPlace(edited);
    const disk = buildQuotientPipeline(edited);
    expect(disk.surfaceClassification.value?.classification?.label).toContain("Disk");
    expect(matchesTopologyPresetDiagram(edited, "cylinder")).toBe(false);
    expect(disk.realizations.every((entry) => entry.kind === "schematic")).toBe(true);
    expect(buildQuotientPipeline(original).realizations[0]?.id).toContain("cylinder-smooth");
  });

  it.each(["cone", "suspension", "sphere_boundary_contraction", "dunce_map"])("invalidates specialized models for edited %s while accepting layout changes", (id) => {
    const diagram = TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
    diagram.vertices[0]!.x += 0.1;
    diagram.name = "Renamed layout";
    expect(matchesTopologyPresetDiagram(diagram, id)).toBe(true);
    diagram.faces.pop();
    expect(matchesTopologyPresetDiagram(diagram, id)).toBe(false);
    expect(buildQuotientPipeline(diagram).realizations.every((entry) => entry.kind === "schematic")).toBe(true);
  });

  it.each(["preset/cone", "preset/sphere-boundary-contraction"])("preserves the mathematics of legacy source %s without a misleading specialization", (id) => {
    const diagram = TOPOLOGY_PRESET_BY_ID.get("dunce_cap")!.buildDiagram();
    diagram.id = id;
    const loaded = migrateTopologyDocument({
      format: "math3d-topology", version: 1, extension: ".math3d-topology",
      savedAt: "2026-09-01T00:00:00Z", payload: { diagram },
    })!;
    expect(loaded.diagram).toEqual(diagram);
    expect(loaded.buildResult.homology.value?.integer.groups[1].notation).toBe("Z/3Z");
    expect(loaded.buildResult.realizations.every((entry) => entry.kind === "schematic")).toBe(true);
  });
});
