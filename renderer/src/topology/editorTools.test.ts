import { describe, expect, it } from "vitest";
import { TOPOLOGY_PRESET_BY_ID } from "./presets";
import {
  addEdgeToDiagram,
  addFaceFromAttachmentWord,
  addVertexToDiagram,
  moveVertexInDiagram,
  reverseFaceAttachment,
  setFaceAttachmentWord,
  subdivideFaceByDiagonal,
} from "./editorTools";
import { buildDiagramFromPolygonWord, parsePolygonWord } from "./polygonWord";
import { buildQuotientPipeline } from "./quotientBuilder";

describe("topology editor tools", () => {
  it("adds vertex/edge and regenerates face boundary word", () => {
    const preset = TOPOLOGY_PRESET_BY_ID.get("dunce_cap");
    expect(preset).toBeTruthy();
    const base = preset!.buildDiagram();

    const withVertex = addVertexToDiagram(base, 0.15, -0.2);
    expect(withVertex.vertices.length).toBe(base.vertices.length + 1);

    const newVertexId = withVertex.vertices[withVertex.vertices.length - 1]?.id ?? "";
    const firstVertexId = withVertex.vertices[0]?.id ?? "";
    const withEdge = addEdgeToDiagram(withVertex, firstVertexId, newVertexId, true);
    const newEdgeId = withEdge.edges[withEdge.edges.length - 1]?.id ?? "";

    expect(withEdge.edges.length).toBe(withVertex.edges.length + 1);
    expect(withEdge.faceBoundaryWords[withEdge.faces[0].id]).toContain(newEdgeId);
  });

  it("keeps moved vertices within canvas bounds", () => {
    const preset = TOPOLOGY_PRESET_BY_ID.get("dunce_cap");
    expect(preset).toBeTruthy();
    const base = preset!.buildDiagram();
    const firstVertexId = base.vertices[0]?.id ?? "";

    const moved = moveVertexInDiagram(base, firstVertexId, 4.0, -4.0);
    const movedVertex = moved.vertices.find((entry) => entry.id === firstVertexId);
    expect(movedVertex?.x).toBeLessThanOrEqual(2.6);
    expect(movedVertex?.y).toBeGreaterThanOrEqual(-2.0);

  });

  it("preserves inverse signs and supports controlled face editing", () => {
    const base = buildDiagramFromPolygonWord(parsePolygonWord("a b a^-1 b^-1"));
    const edited = setFaceAttachmentWord(base, "f0", "a b a^-1 b^-1");
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.normalizedWord).toBe("a b a^-1 b^-1");

    const reversed = reverseFaceAttachment(edited.diagram, "f0");
    expect(reversed.faceBoundaryWords.f0).toBe("b a b^-1 a^-1");

    const added = addFaceFromAttachmentWord(edited.diagram, "a b a^-1 b^-1", "Second face");
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.diagram.faces).toHaveLength(2);
    expect(added.diagram.faces[1]?.name).toBe("Second face");
  });

  it("subdivides a source face by a stable diagonal without changing Euler characteristic", () => {
    const disk = buildDiagramFromPolygonWord(parsePolygonWord("a b c d"));
    const before = buildQuotientPipeline(disk).quotient.invariants?.eulerCharacteristic;
    const divided = subdivideFaceByDiagonal(disk, "f0");
    expect(divided.ok).toBe(true);
    if (!divided.ok) return;
    expect(divided.diagram.faces).toHaveLength(2);
    expect(divided.diagram.edges).toHaveLength(5);
    expect(buildQuotientPipeline(divided.diagram).quotient.invariants?.eulerCharacteristic).toBe(before);
  });
});
