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
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { buildDiagramFromPolygonWord, parsePolygonWord } from "./polygonWord";
import { buildQuotientPipeline } from "./quotientBuilder";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";
import { inspectVisualAttachment } from "./visualCellAuthoring";

describe("topology editor tools", () => {
  it("adds vertices and edges while preserving every signed face boundary", () => {
    const base = buildFiniteSourceDiagram({
      kind: "simplicial", name: "Two triangles", vertices: "a b c d", edges: "", faces: "a b c\na c d",
    });

    const withVertex = addVertexToDiagram(base, 0.15, -0.2);
    expect(withVertex.vertices).toEqual([...base.vertices, { id: "v0", x: 0.15, y: -0.2 }]);
    const withEdge = addEdgeToDiagram(withVertex, "a", "v0");

    expect(withEdge.edges).toEqual([...base.edges, { id: "e5", from: "a", to: "v0" }]);
    expect(withEdge.faces).toEqual(base.faces);
    expect(withEdge.faceBoundaryWords).toEqual(base.faceBoundaryWords);
    for (const face of withEdge.faces) expect(inspectVisualAttachment(withEdge, face.boundary).closed).toBe(true);
  });

  it("connects an isolated point to a filled triangle with exact homology and one-step undo and redo", () => {
    const base = buildFiniteSourceDiagram({
      kind: "simplicial", name: "Disk and isolated point", vertices: "a b c d", edges: "", faces: "a b c",
    });
    const connected = addEdgeToDiagram(base, "a", "d");
    const before = buildQuotientPipeline(base).homology;
    const after = buildQuotientPipeline(connected).homology;
    expect(before.status).toBe("exact");
    expect(before.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z^2", "0", "0"]);
    expect(after.status).toBe("exact");
    expect(after.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "0", "0"]);

    const history = new TopologyDiagramCommandAdapter(base);
    history.commit(connected);
    expect(history.historyState().undoCount).toBe(1);
    expect(history.undo()).toEqual(base);
    expect(history.redo()).toEqual(connected);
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
