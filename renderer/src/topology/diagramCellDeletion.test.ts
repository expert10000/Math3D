import { describe, expect, it } from "vitest";
import { applyDiagramCellDeletion, planDiagramCellDeletion } from "./editorTools";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { buildQuotientPipeline } from "./quotientBuilder";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";
import type { FundamentalDiagram } from "./types";
import { inspectVisualAttachment } from "./visualCellAuthoring";

const disk = () => buildFiniteSourceDiagram({
  kind: "simplicial", name: "Two triangles", vertices: "a b c d", edges: "", faces: "a b c\na c d",
});
const h1 = (source: FundamentalDiagram) => buildQuotientPipeline(source).homology.value?.integer.groups[1]?.notation;

describe("source cell deletion plans", () => {
  it("previews both signed uses of the shared diagonal and commits once with exact undo and replay", () => {
    const source = disk();
    const before = JSON.stringify(source);
    expect(source.faces.map((face) => face.boundary.find(({ edgeId }) => edgeId === "e2")?.direction)).toEqual([-1, 1]);
    const adapter = new TopologyDiagramCommandAdapter(source);
    const plan = planDiagramCellDeletion(source, { dimension: 1, id: "e2" })!;
    expect(plan).toMatchObject({ vertices: [], edges: ["e2"], faces: ["f0", "f1"] });
    expect(JSON.stringify(source)).toBe(before);
    expect(adapter.historyState().undoCount).toBe(0);
    expect(h1(source)).toBe("0");

    const result = applyDiagramCellDeletion(source, plan);
    expect(result.vertices).toEqual(source.vertices);
    expect(result.edges.map(({ id }) => id)).toEqual(["e0", "e1", "e3", "e4"]);
    expect(result.faces).toEqual([]);
    expect(result.faceBoundaryWords).toEqual({});
    expect(h1(result)).toBe("Z");
    adapter.commit(result);
    expect(adapter.historyState().undoCount).toBe(1);
    expect(adapter.undo()).toEqual(source);
    expect(h1(adapter.current())).toBe("0");
    expect(adapter.redo()).toEqual(result);
    expect(TopologyDiagramCommandAdapter.restore(adapter.exportReplay()).current()).toEqual(result);
    expect(JSON.stringify(source)).toBe(before);
  });

  it("removes a vertex, its incident edges including loops, and each dependent face once", () => {
    const source = buildFiniteSourceDiagram({
      kind: "cw", name: "Paired source", vertices: "a b c", edges: "l a a\ns a b\nt b c\nr c b",
      faces: "f0: l s s^-1 l^-1\nf1: t r",
    });
    source.edgePairings = { s: ["t"], t: ["s", "r"], r: ["t"] };

    const plan = planDiagramCellDeletion(source, { dimension: 0, id: "a" })!;
    expect(plan).toMatchObject({ vertices: ["a"], edges: ["l", "s"], faces: ["f0"] });
    const result = applyDiagramCellDeletion(source, plan);
    expect(result.vertices.map(({ id }) => id)).toEqual(["b", "c"]);
    expect(result.edges.map(({ id }) => id)).toEqual(["t", "r"]);
    expect(result.vertexLabels).toEqual({ b: "b", c: "c" });
    expect(result.edgeLabels).toEqual({ t: "t", r: "r" });
    expect(result.edgeOrientations).toEqual({ t: 1, r: 1 });
    expect(result.edgePairings).toEqual({ t: ["r"], r: ["t"] });
    expect(result.faces).toEqual([source.faces[1]]);
    expect(result.faceBoundaryWords).toEqual({ f1: source.faceBoundaryWords.f1 });
    expect(inspectVisualAttachment(result, result.faces[0]!.boundary).closed).toBe(true);

    const adapter = new TopologyDiagramCommandAdapter(source);
    adapter.commit(result);
    expect(adapter.undo()).toEqual(source);
  });

  it("plans leaf deletion and rejects missing targets or a stale preview", () => {
    const source = disk();
    const plan = planDiagramCellDeletion(source, { dimension: 2, id: "f0" })!;
    expect(plan).toMatchObject({ vertices: [], edges: [], faces: ["f0"] });
    expect(planDiagramCellDeletion(source, { dimension: 1, id: "missing" })).toBeNull();
    expect(() => applyDiagramCellDeletion({ ...source }, plan)).toThrow("The source changed");
    const result = applyDiagramCellDeletion(source, plan);
    expect(result.edges).toEqual(source.edges);
    expect(result.faces).toEqual([source.faces[1]]);
  });
});
