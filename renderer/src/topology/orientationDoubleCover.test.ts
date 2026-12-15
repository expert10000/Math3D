import { describe, expect, it } from "vitest";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { subdivideFaceByDiagonal } from "./editorTools";
import { previewOrientationDoubleCover } from "./orientationDoubleCover";
import { TOPOLOGY_PRESET_BY_ID } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";

const preset = (id: string) => TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
const preview = (input: ReturnType<typeof buildQuotientPipeline>) =>
  previewOrientationDoubleCover(input.topologyObject, input.surfaceClassification);

describe("orientation double covers", () => {
  it.each([
    { id: "mobius_from_rectangle", counts: [4, 6, 2], rims: 2, genus: 0, groups: ["Z", "Z", "0"] },
    { id: "projective_plane", counts: [4, 4, 2], rims: 0, genus: 0, groups: ["Z", "0", "Z"] },
    { id: "klein_bottle_square", counts: [2, 4, 2], rims: 0, genus: 1, groups: ["Z", "Z^2", "Z"] },
  ])("lifts $id to the expected connected orientable surface", ({ id, counts, rims, genus, groups }) => {
    const source = buildQuotientPipeline(preset(id));
    const sourceBefore = JSON.stringify(source.topologyObject);
    const cover = preview(source);
    if (cover.kind !== "ready") throw new Error(cover.reason);
    const exactCover = buildQuotientPipeline(cover.diagram);
    const { vertices, edges, faces } = exactCover.topologyObject.canonical;
    expect([vertices.length, edges.length, faces.length]).toEqual(counts);
    expect(exactCover.cellularBoundaryOperators.value?.chainCondition.holds).toBe(true);
    expect(exactCover.homology.status).toBe("exact");
    expect(exactCover.homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(groups);
    expect(exactCover.surfaceClassification.status).toBe("certified-within-model");
    expect(exactCover.surfaceClassification.value?.classification).toMatchObject({
      family: "orientable", genus, boundaryComponents: rims,
    });
    expect(JSON.stringify(source.topologyObject)).toBe(sourceBefore);
  });

  it("uses both same-sheet and cross-sheet joins on a subdivided Möbius band", () => {
    const diagram = preset("mobius_from_rectangle");
    const subdivided = subdivideFaceByDiagonal(diagram, diagram.faces[0]!.id);
    if (!subdivided.ok) throw new Error(subdivided.errors.join(" "));
    const cover = preview(buildQuotientPipeline(subdivided.diagram));
    if (cover.kind !== "ready") throw new Error(cover.reason);
    const { topologyObject, surfaceClassification, homology } = buildQuotientPipeline(cover.diagram);
    const { vertices, edges, faces } = topologyObject.canonical;
    expect([vertices.length, edges.length, faces.length]).toEqual([4, 8, 4]);
    expect(homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "Z", "0"]);
    expect(surfaceClassification.value?.classification).toMatchObject({ family: "orientable", genus: 0, boundaryComponents: 2 });
  });

  it("withholds the cover for orientable, singular, and stale inputs", () => {
    const mobius = buildQuotientPipeline(preset("mobius_from_rectangle"));
    expect(preview(buildQuotientPipeline(preset("torus_square")))).toMatchObject({ kind: "unavailable", reason: expect.stringContaining("non-orientable") });
    expect(preview(buildQuotientPipeline(preset("dunce_cap")))).toMatchObject({ kind: "unavailable", reason: expect.stringContaining("certificate") });
    const projective = buildQuotientPipeline(preset("projective_plane"));
    expect(previewOrientationDoubleCover(mobius.topologyObject, projective.surfaceClassification))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("current") });
  });

  it("rejects lifted cell and signed occurrence counts above the exact limits before construction", () => {
    const { topologyObject, surfaceClassification } = buildQuotientPipeline(preset("mobius_from_rectangle"));
    const { canonical } = topologyObject;
    const { maxChainDimension, maxAttachmentOccurrences } = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS;
    const overBudget = [
      { ...canonical, edges: Array(maxChainDimension / 2 + 1).fill(canonical.edges[0]) },
      { ...canonical, faces: [{ ...canonical.faces[0]!, attachment: Array(maxAttachmentOccurrences / 2 + 1).fill(canonical.faces[0]!.attachment[0]) }] },
    ];
    for (const candidate of overBudget) {
      expect(previewOrientationDoubleCover({ ...topologyObject, canonical: candidate }, surfaceClassification))
        .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("exact limits") });
    }
  });
});
