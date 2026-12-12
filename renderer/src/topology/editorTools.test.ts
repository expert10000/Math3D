import { describe, expect, it } from "vitest";
import { TOPOLOGY_PRESET_BY_ID } from "./presets";
import {
  addEdgeToDiagram,
  addFaceFromAttachmentWord,
  addVertexToDiagram,
  formatFaceAttachmentById,
  moveVertexInDiagram,
  renameDiagramCell,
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
    const word = formatFaceAttachmentById(base, base.faces[0])!;
    const edited = setFaceAttachmentWord(base, "f0", word);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.normalizedWord).toBe("a b a^-1 b^-1");
    expect(setFaceAttachmentWord(base, "f0", base.edges[0]!.id)).toMatchObject({
      ok: false, errors: [expect.stringContaining("Attachment is not closed")],
    });

    const reversed = reverseFaceAttachment(edited.diagram, "f0");
    expect(reversed.faceBoundaryWords.f0).toBe("b a b^-1 a^-1");

    const added = addFaceFromAttachmentWord(edited.diagram, word, "Second face");
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.diagram.faces).toHaveLength(2);
    expect(added.diagram.faces[1]?.name).toBe("Second face");
  });

  it("round-trips the exact case of edge IDs and preserves homology when renaming a face", () => {
    const base = buildFiniteSourceDiagram({
      kind: "cw", name: "Two loops", vertices: "v", edges: "a v v\nA v v", faces: "f: A A\ng: a",
    });
    const word = formatFaceAttachmentById(base, base.faces[0]);
    expect(word).toBe("A A");
    const renamed = renameDiagramCell(base, 2, "f", "Renamed");
    const result = setFaceAttachmentWord(renamed, "f", word!);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.diagram.faces[0]).toEqual({ ...base.faces[0], name: "Renamed" });
    expect(buildQuotientPipeline(result.diagram).homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "Z/2Z", "0"]);

    base.edgeOrientations.A = -1;
    const signedWord = formatFaceAttachmentById(base, base.faces[0]);
    expect(signedWord).toBe("A^-1 A^-1");
    const signed = setFaceAttachmentWord(base, "f", signedWord!);
    expect(signed.ok && signed.diagram.faces[0]?.boundary).toEqual(base.faces[0]?.boundary);
  });

  it("requires exact IDs for shared labels and preserves repeated occurrences of the chosen edge", () => {
    const base = buildFiniteSourceDiagram({
      kind: "cw", name: "Parallel loops", vertices: "v", edges: "e0 v v\ne1 v v\ne2 v v", faces: "f: e1 e1",
    });
    base.edgeLabels = { e0: "x", e1: "x", e2: "solo" };
    const before = JSON.stringify(base);
    const rejected = setFaceAttachmentWord(base, "f", "x x");
    expect(rejected).toMatchObject({
      ok: false,
      errors: ["Label 'x' matches multiple source edges. Use an edge ID from e0, e1."],
      diagram: base,
    });
    expect(addFaceFromAttachmentWord(base, "x")).toMatchObject({ ok: false });
    expect(JSON.stringify(base)).toBe(before);

    const repeated = setFaceAttachmentWord(base, "f", formatFaceAttachmentById(base, base.faces[0])!);
    expect(repeated.ok && repeated.diagram.faces[0]?.boundary).toEqual(base.faces[0]?.boundary);
    const unique = addFaceFromAttachmentWord(base, "SOLO⁻¹");
    expect(unique.ok && unique.diagram.faces[1]?.boundary).toEqual([{ edgeId: "e2", direction: -1 }]);

    const imported = { ...base.faces[0]!, boundary: [{ edgeId: "e1^-1", direction: 1 as const }] };
    expect(formatFaceAttachmentById(base, imported)).toBeNull();
  });

  it.each([false, true])("subdivides a disk without identifying the diagonal with a boundary edge (reverse=%s)", (reverse) => {
    const disk = buildDiagramFromPolygonWord(parsePolygonWord("a b c d e f"));
    const oriented = reverse ? reverseFaceAttachment(disk, "f0") : disk;
    const source = renameDiagramCell(oriented, 1, "e1", "e6");
    const before = buildQuotientPipeline(source);
    const divided = subdivideFaceByDiagonal(source, "f0");
    expect(divided.ok).toBe(true);
    if (!divided.ok) return;
    expect(divided.diagram.faces).toHaveLength(2);
    expect(divided.diagram.edges).toHaveLength(7);
    expect(divided.diagram.edgeLabels.e6).toBe("");
    expect(divided.diagram.edgePairings.e6).toEqual([]);
    for (const face of divided.diagram.faces) expect(inspectVisualAttachment(divided.diagram, face.boundary).closed).toBe(true);
    expect(divided.diagram.faces.map((face) => face.boundary.filter(({ edgeId }) => edgeId === "e6"))).toEqual([
      [{ edgeId: "e6", direction: -1 }], [{ edgeId: "e6", direction: 1 }],
    ]);

    const after = buildQuotientPipeline(divided.diagram);
    expect(after.edgeClassBySource.e6).toBeDefined();
    expect(after.edgeClassBySource.e6).not.toBe(after.edgeClassBySource.e1);
    expect(before.quotient.invariants?.eulerCharacteristic).toBe(1);
    expect(after.quotient.invariants?.eulerCharacteristic).toBe(1);
    for (const result of [before, after]) {
      expect(result.homology.status).toBe("exact");
      expect(result.homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "0", "0"]);
    }

    const history = new TopologyDiagramCommandAdapter(source);
    history.commit(divided.diagram);
    expect(history.historyState().undoCount).toBe(1);
    expect(history.undo()).toEqual(source);
  });

  it("reports all broken joins, including closing gaps, without changing an open source", () => {
    const disk = buildDiagramFromPolygonWord(parsePolygonWord("a b c d e f"));
    disk.faces[0]!.boundary[0]!.direction = -1;
    const before = JSON.stringify(disk);
    expect(subdivideFaceByDiagonal(disk, "f0")).toMatchObject({
      ok: false,
      errors: [expect.stringContaining("occurrences 1 and 2"), expect.stringContaining("occurrences 6 and 1")],
    });
    expect(JSON.stringify(disk)).toBe(before);

    disk.faces[0]!.boundary[0]!.direction = 1;
    disk.faces[0]!.boundary[2]!.edgeId = "missing";
    expect(subdivideFaceByDiagonal(disk, "f0")).toMatchObject({
      ok: false, errors: [expect.stringContaining("Occurrence 3")],
    });
  });

  it("avoids reusing a diagonal ID already referenced by a dangling pairing", () => {
    const disk = buildDiagramFromPolygonWord(parsePolygonWord("a b c d e f"));
    disk.edgePairings.e1 = ["e6"];
    const divided = subdivideFaceByDiagonal(disk, "f0");
    expect(divided.ok && divided.diagram.edges.at(-1)?.id).toBe("e7");
    expect(divided.ok && divided.diagram.edgePairings.e1).toEqual(["e6"]);
    expect(divided.ok && divided.diagram.edgePairings.e7).toEqual([]);
  });
});
