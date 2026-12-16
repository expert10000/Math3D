import { describe, expect, it } from "vitest";
import { previewCocycleDoubleCover } from "./cocycleDoubleCover";
import { computeCoverH1Projection, verifiesCoverChainMap } from "./coverH1Projection";
import { decomposeIntegralOneCycle } from "./core/integralOneChain";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { executeTopologyPreview, isTopologyPreviewOutput } from "./previewOperation";
import { buildQuotientPipeline } from "./quotientBuilder";

const authored = (faces: string) => buildQuotientPipeline(buildFiniteSourceDiagram({
  kind: "cw", name: "One loop", vertices: "v", edges: "a v v", faces,
}));

describe("integral H1 projection of a cocycle double cover", () => {
  it("uses the worker operation to send the order-two lifted class to 2 mod 4", () => {
    const source = authored("f: a a a a");
    const { canonical } = source.topologyObject;
    const edge = source.edgeClassBySource.a;
    const output = executeTopologyPreview({ kind: "cover-h1-projection", base: canonical, edges: [edge] });
    expect(isTopologyPreviewOutput(JSON.parse(JSON.stringify(output)))).toBe(true);
    expect(output).toMatchObject({
      kind: "cover-h1-projection",
      result: { kind: "exact", coverGroup: "Z/2Z", baseGroup: "Z/4Z", verifiedFaces: 2, images: [
        { coordinates: [{ generatorId: "H1-torsion-1", coefficient: "2", order: "4" }] },
      ] },
    });
  });

  it("verifies the signed face attachments and projects a lifted face boundary to zero in base H1", () => {
    const source = authored("f: a a a a");
    const { canonical } = source.topologyObject;
    const cover = previewCocycleDoubleCover(canonical, [source.edgeClassBySource.a]);
    if (cover.kind !== "ready") throw new Error("Missing test cover.");
    expect(verifiesCoverChainMap(canonical, cover)).toBe(true);
    const terms = cover.diagram.faces[0]!.boundary.map(({ edgeId, direction }) =>
      ({ cellId: cover.projection.edges[edgeId]!, coefficient: String(direction) }));
    expect(decomposeIntegralOneCycle(source.cellularBoundaryOperators.value!, source.homology.value!.integer, terms)?.coordinates)
      .toMatchObject([{ coefficient: "0" }]);
    cover.diagram.faces[0]!.boundary[0]!.direction = -1;
    expect(verifiesCoverChainMap(canonical, cover)).toBe(false);
  });

  it("projects the selected connected circle cover onto the subgroup 2Z", () => {
    const source = authored("");
    const cover = computeCoverH1Projection(source.topologyObject.canonical, [source.edgeClassBySource.a]);
    if (cover.kind !== "exact") throw new Error(cover.message);
    expect([cover.coverGroup, cover.baseGroup, cover.verifiedFaces]).toEqual(["Z", "Z", 0]);
    expect(cover.images).toHaveLength(1);
    expect(cover.images[0]?.coordinates).toMatchObject([{ generatorId: "H1-free-1", coefficient: expect.stringMatching(/^-?2$/) }]);
  });

  it("projects both generators of the trivial circle cover and withholds an odd face", () => {
    expect(computeCoverH1Projection(authored("").topologyObject.canonical, [])).toMatchObject({
      kind: "exact", coverGroup: "Z^2", baseGroup: "Z",
      images: [
        { coordinates: [{ coefficient: expect.stringMatching(/^-?1$/) }] },
        { coordinates: [{ coefficient: expect.stringMatching(/^-?1$/) }] },
      ],
    });
    const source = authored("f: a");
    expect(computeCoverH1Projection(source.topologyObject.canonical, [source.edgeClassBySource.a]))
      .toMatchObject({ kind: "unavailable", message: expect.stringContaining("odd evaluation") });
  });
});
