import { describe, expect, it } from "vitest";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { subdivideFaceByDiagonal } from "./editorTools";
import { liftOrientationLoop, previewOrientationDoubleCover } from "./orientationDoubleCover";
import { projectSourceEdgeOccurrences } from "./projectSourceOneChain";
import { TOPOLOGY_PRESET_BY_ID } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";

const preset = (id: string) => TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
const occurrence = (edgeId: string, direction: 1 | -1 = 1) => ({ edgeId, direction });
const checkMobiusWalk = (trace: ReturnType<typeof occurrence>[]) => {
  const diagram = preset("mobius_from_rectangle");
  const source = buildQuotientPipeline(diagram);
  return liftOrientationLoop(source.topologyObject, source.surfaceClassification, projectSourceEdgeOccurrences(diagram, source, trace));
};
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

describe("ordered orientation loop lifts", () => {
  it("exchanges lifts for the Möbius core and returns along the other lifted edges on a second pass", () => {
    const core = [occurrence("e0"), occurrence("e1")];
    const once = checkMobiusWalk(core);
    const twice = checkMobiusWalk([...core, ...core]);
    if (once.kind !== "lifted" || twice.kind !== "lifted") throw new Error("Missing verified Möbius lift.");
    expect(once.steps).toHaveLength(2);
    expect(once.end).not.toBe(once.start);
    expect(twice.steps).toHaveLength(4);
    expect(twice.steps.slice(0, 2)).toEqual(once.steps);
    expect(twice.steps[2]!.start).toBe(once.end);
    expect(twice.steps.map(({ baseEdgeId }) => baseEdgeId)).toEqual(["qE0", "qE1", "qE0", "qE1"]);
    expect(new Set(twice.steps.map(({ edgeId }) => edgeId)).size).toBe(4);
    expect(twice.end).toBe(twice.start);
  });

  it("returns for a rim and for an exact backtrack, keeping the reverse signs", () => {
    const rim = checkMobiusWalk([occurrence("e0"), occurrence("e2", -1)]);
    const backtrack = checkMobiusWalk([occurrence("e1"), occurrence("e1", -1)]);
    if (rim.kind !== "lifted" || backtrack.kind !== "lifted") throw new Error("Missing verified return.");
    expect(rim.end).toBe(rim.start);
    expect(rim.steps.map(({ baseEdgeId, direction }) => ({ baseEdgeId, direction })))
      .toEqual([{ baseEdgeId: "qE0", direction: 1 }, { baseEdgeId: "qE2", direction: -1 }]);
    expect(backtrack.end).toBe(backtrack.start);
    expect(backtrack.steps[1]).toEqual({ ...backtrack.steps[0], direction: -1, start: backtrack.steps[0]!.end, end: backtrack.start });
  });

  it("identifies the first broken join or closing gap before lifting", () => {
    expect(checkMobiusWalk([occurrence("e0"), occurrence("e2")]))
      .toEqual({ kind: "broken-walk", after: 1, before: 2, end: "qV1", start: "qV0", closing: false });
    expect(checkMobiusWalk([occurrence("e0")]))
      .toEqual({ kind: "broken-walk", after: 1, before: 1, end: "qV1", start: "qV0", closing: true });
    expect(checkMobiusWalk([])).toMatchObject({ kind: "unavailable" });
  });

  it("uses the current surface certificate and existing trace bound", () => {
    const mobius = buildQuotientPipeline(preset("mobius_from_rectangle"));
    const torus = buildQuotientPipeline(preset("torus_square"));
    expect(liftOrientationLoop(torus.topologyObject, torus.surfaceClassification, [occurrence("qE0")]))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("non-orientable") });
    expect(liftOrientationLoop(mobius.topologyObject, torus.surfaceClassification, [occurrence("qE0")]))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("current") });
    const limit = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences;
    expect(liftOrientationLoop(mobius.topologyObject, mobius.surfaceClassification, Array(limit + 1).fill(occurrence("qE0"))))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining(String(limit)) });
  });
});
