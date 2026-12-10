import { describe, expect, it } from "vitest";
import { applyVisualCellEdit as edit, emptyVisualDiagram, inspectVisualAttachment, visualAttachmentPath, visualCellLayout } from "./visualCellAuthoring";
import { buildQuotientPipeline } from "./quotientBuilder";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";
const triangleVertices = () => [[-1, -0.8], [1, -0.8], [0, 1]].reduce((d, [x, y]) => edit(d, { kind: "vertex", point: { x: x!, y: y! } }), emptyVisualDiagram());
const homology = (d: ReturnType<typeof emptyVisualDiagram>) => buildQuotientPipeline(d).homology.value?.integer.groups.map((g) => g.notation);
const circle = () => [["v0", "v1"], ["v1", "v2"], ["v2", "v0"]].reduce((d, [from, to]) => edit(d, { kind: "edge", from: from!, to: to! }), triangleVertices());
describe("visual source cell authoring", () => {
  it("creates a circle and fills it with one oriented triangle without duplicating edges", () => {
    const source = circle(), before = JSON.stringify(source);
    expect(homology(source)).toEqual(["Z", "Z", "0"]);
    const filled = edit(source, { kind: "triangle", vertices: ["v0", "v2", "v1"] });
    expect(filled.edges).toHaveLength(3); expect(filled.faces).toHaveLength(1);
    expect(homology(filled)).toEqual(["Z", "0", "0"]);
    expect(JSON.stringify(source)).toBe(before);
    expect(() => edit(filled, { kind: "triangle", vertices: ["v2", "v0", "v1"] })).toThrow("already exists");
  });
  it("creates triangle closure as one replayable edit and undoes its generated edges too", () => {
    const source = triangleVertices(), adapter = new TopologyDiagramCommandAdapter(source);
    const filled = edit(source, { kind: "triangle", vertices: ["v0", "v1", "v2"] });
    adapter.commit(filled); expect(adapter.historyState().undoCount).toBe(1);
    expect(adapter.undo()).toEqual(source); expect(adapter.current().edges).toHaveLength(0);
    expect(adapter.redo()).toEqual(filled);
    expect(TopologyDiagramCommandAdapter.restore(adapter.exportReplay()).current()).toEqual(filled);
  });
  it.each([1, -1] as const)("draws a loop and preserves degree-three CW attachment signs (%s)", (direction) => {
    let source = edit(emptyVisualDiagram(), { kind: "vertex", point: { x: 0, y: 0 } });
    source = edit(source, { kind: "edge", from: "v0", to: "v0" });
    source = edit(source, { kind: "face", name: "Moore", attachment: Array.from({ length: 3 }, () => ({ edgeId: "e0", direction })) });
    expect(homology(source)).toEqual(["Z", "Z/3Z", "0"]);
    expect(buildQuotientPipeline(source).cellularBoundaryOperators.value?.boundary2.entries).toEqual([[String(3 * direction)]]);
  });
  it("checks partial walk continuity and refuses open face attachments atomically", () => {
    const source = circle(), before = JSON.stringify(source);
    expect(visualAttachmentPath(source, [{ edgeId: "e0", direction: 1 }])).toEqual({ start: "v0", end: "v1", closed: false });
    expect(() => edit(source, { kind: "face", name: "bad", attachment: [{ edgeId: "e0", direction: 1 }] })).toThrow("closed");
    expect(() => visualAttachmentPath(source, [{ edgeId: "e0", direction: 1 }, { edgeId: "e2", direction: 1 }])).toThrow("start at");
    expect(() => visualAttachmentPath(source, [{ edgeId: "missing", direction: 1 }])).toThrow("existing edge");
    expect(JSON.stringify(source)).toBe(before);
  });
  it("reports all broken joins and keeps closure separate using signed occurrence order", () => {
    const source = circle();
    const inspect = (directions: readonly (1 | -1)[]) => inspectVisualAttachment(source, directions.map((direction, i) => ({ edgeId: `e${i}`, direction })));
    expect(inspect([1, 1, 1])).toMatchObject({ closed: true, gaps: [] });
    expect(inspect([1, 1])).toMatchObject({
      closed: false,
      gaps: [{ kind: "closure", after: 1, before: 0, endVertex: "v2", startVertex: "v0" }],
    });
    expect(inspect([1, -1, 1])).toMatchObject({
      closed: false,
      gaps: [
        { kind: "join", after: 0, before: 1, endVertex: "v1", startVertex: "v2" },
        { kind: "join", after: 1, before: 2, endVertex: "v1", startVertex: "v2" },
      ],
    });
    expect(inspect([-1, 1, 1]).gaps.map((gap) => gap.kind)).toEqual(["join", "closure"]);
    expect(inspectVisualAttachment(source, [{ edgeId: "e0", direction: 1 }, { edgeId: "e0", direction: -1 }])).toMatchObject({ closed: true, gaps: [] });
    expect(inspectVisualAttachment(source, [{ edgeId: "missing", direction: 1 }])).toMatchObject({ closed: false, gaps: [], invalidOccurrences: [0] });
  });
  it("revises a face in place, keeping its identity and rejecting invalid replacements atomically", () => {
    let source = edit(emptyVisualDiagram(), { kind: "vertex", point: { x: 0, y: 0 } });
    source = edit(source, { kind: "edge", from: "v0", to: "v0" });
    const word = [{ edgeId: "e0", direction: 1 }] as const;
    source = edit(source, { kind: "face", name: "Original", attachment: [...word, ...word, ...word] });
    expect(() => edit(source, { kind: "face", faceId: "missing", name: "Missing", attachment: word })).toThrow("Unknown source face");
    expect(() => edit(source, { kind: "face", faceId: "f0", name: "Empty", attachment: [] })).toThrow("closed");
    expect(source.faces[0]?.name).toBe("Original");
    expect(homology(source)).toEqual(["Z", "Z/3Z", "0"]);

    const revised = edit(source, { kind: "face", faceId: "f0", name: "Revised", attachment: word });
    expect(revised.faces).toEqual([{ id: "f0", name: "Revised", boundary: word }]);
    expect(revised.faceBoundaryWords).toEqual({ f0: "e0" });
    expect(homology(revised)).toEqual(["Z", "0", "0"]);

    const adapter = new TopologyDiagramCommandAdapter(source);
    adapter.commit(revised);
    expect(adapter.historyState().undoCount).toBe(1);
    expect(adapter.undo()).toEqual(source);
    expect(adapter.redo()).toEqual(revised);
  });
  it("requires explicit edge choices for parallel edges and never glues a new edge by label", () => {
    let source = triangleVertices(); source = edit(source, { kind: "edge", from: "v0", to: "v1" });
    source = edit(source, { kind: "edge", from: "v1", to: "v0" });
    expect(() => edit(source, { kind: "triangle", vertices: ["v0", "v1", "v2"] })).toThrow("ambiguous");
    source.edgeLabels.e0 = "e2";
    source = edit(source, { kind: "edge", from: "v0", to: "v2" });
    expect(buildQuotientPipeline(source).topologyObject.canonical.edges).toHaveLength(3);
  });
  it("deletes cells only after their higher-dimensional dependents are removed", () => {
    let source = edit(circle(), { kind: "triangle", vertices: ["v0", "v1", "v2"] });
    expect(() => edit(source, { kind: "delete", cell: { dimension: 1, id: "e0" } })).toThrow("attached faces");
    expect(() => edit(source, { kind: "delete", cell: { dimension: 0, id: "v0" } })).toThrow("incident edges");
    source = edit(source, { kind: "delete", cell: { dimension: 2, id: "f0" } });
    expect(homology(source)).toEqual(["Z", "Z", "0"]);
    source = edit(source, { kind: "delete", cell: { dimension: 1, id: "e0" } });
    expect(source.edges).toHaveLength(2); expect(homology(source)).toEqual(["Z", "0", "0"]);
  });
  it("fits old pixel-like layouts and moves vertices without changing exact algebra", () => {
    const source = circle(); source.vertices = source.vertices.map((v) => ({ ...v, x: v.x * 120 + 250, y: v.y * 120 + 170 }));
    const layout = visualCellLayout(source); expect(layout.fitted).toBe(true);
    const before = buildQuotientPipeline(source);
    let fitted = edit(source, { kind: "fit" });
    expect(fitted.vertices.every((v) => Math.abs(v.x) <= 2.6 && Math.abs(v.y) <= 1.8)).toBe(true);
    const p = { x: 0.3, y: -0.2 }; const restored = layout.unproject(layout.project(p));
    expect(restored.x).toBeCloseTo(p.x); expect(restored.y).toBeCloseTo(p.y);
    fitted = edit(fitted, { kind: "move", vertexId: "v0", point: p });
    expect(buildQuotientPipeline(fitted).cellularBoundaryOperators.value).toEqual(before.cellularBoundaryOperators.value);
    expect(buildQuotientPipeline(fitted).homology.value).toEqual(before.homology.value);
    const authored = buildFiniteSourceDiagram({ kind: "cw", name: "Torus", vertices: "v", edges: "a v v\nb v v", faces: "f: a b a^-1 b^-1" });
    expect(authored.vertices[0]).toEqual({ id: "v", x: 0, y: 0 });
  });
  it("retains cell/attachment bounds and rejects degenerate triangles or nonfinite positions", () => {
    const source = triangleVertices();
    expect(() => edit(source, { kind: "triangle", vertices: ["v0", "v0", "v1"] })).toThrow("distinct");
    expect(() => edit(source, { kind: "vertex", point: { x: Infinity, y: 0 } })).toThrow("finite");
    source.vertices = Array.from({ length: 256 }, (_, i) => ({ id: `v${i}`, x: 0, y: 0 }));
    expect(() => edit(source, { kind: "vertex", point: { x: 0, y: 0 } })).toThrow("256");
    const loop = edit(edit(emptyVisualDiagram(), { kind: "vertex", point: { x: 0, y: 0 } }), { kind: "edge", from: "v0", to: "v0" });
    expect(() => edit(loop, { kind: "face", name: "too long", attachment: Array.from({ length: 4097 }, () => ({ edgeId: "e0", direction: 1 })) })).toThrow("4096");
  });
});
