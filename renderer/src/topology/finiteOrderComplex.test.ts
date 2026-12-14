import { describe, expect, it } from "vitest";
import { buildFiniteOrderComplexDiagram, previewFiniteOrderComplex } from "./finiteOrderComplex";
import { validateFiniteTopology } from "./finiteTopology";
import { buildQuotientPipeline } from "./quotientBuilder";

const preview = (size: number, family: readonly number[]) => previewFiniteOrderComplex(validateFiniteTopology(size, family));

describe("order complexes of finite topologies", () => {
  it("builds the whole octahedral sphere from strict chains of the six-point topology", () => {
    const result = preview(6, [0, 16, 32, 48, 52, 56, 60, 61, 62, 63]);
    if (result.kind !== "ready") throw new Error("The sphere fixture should be editable.");
    expect([result.classes.length, result.edges.length, result.triangles.length]).toEqual([6, 12, 8]);
    expect(result.edges).toContainEqual(["p0", "p4"]);
    expect(result.triangles).toContainEqual(["p0", "p2", "p4"]);
    const diagram = buildFiniteOrderComplexDiagram(["a", "b", "c", "d", "e", "f"], result);
    const { topologyObject, homology, surfaceClassification } = buildQuotientPipeline(diagram);
    expect([topologyObject.canonical.vertices.length, topologyObject.canonical.edges.length, topologyObject.canonical.faces.length])
      .toEqual([6, 12, 8]);
    expect(homology.status).toBe("exact");
    expect(homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "0", "Z"]);
    expect(surfaceClassification.value?.classification?.label).toBe("Sphere (orientable genus 0)");
  });

  it("resolves the specialization direction independently of universe order", () => {
    const result = preview(3, [0, 1, 3, 7]);
    expect(result).toMatchObject({
      kind: "ready", edges: [["p1", "p0"], ["p2", "p0"], ["p2", "p1"]], triangles: [["p2", "p1", "p0"]],
    });
  });

  it("identifies indistinguishable points and retains their labels in the editable source", () => {
    const result = preview(3, [0, 7]);
    expect(result).toEqual({ kind: "ready", classes: [{ id: "p0", points: 7 }], edges: [], triangles: [] });
    if (result.kind !== "ready") throw new Error("The point fixture should be editable.");
    const diagram = buildFiniteOrderComplexDiagram(["a point", "β", "c"], result);
    expect(diagram.vertexLabels).toEqual({ p0: "{a point, β, c}" });
    const { homology } = buildQuotientPipeline(diagram);
    expect(homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "0", "0"]);
  });

  it("produces the empty complex for the empty space", () => {
    const result = preview(0, [0]);
    expect(result).toEqual({ kind: "ready", classes: [], edges: [], triangles: [] });
    if (result.kind !== "ready") throw new Error("The empty fixture should be editable.");
    const { homology } = buildQuotientPipeline(buildFiniteOrderComplexDiagram([], result));
    expect(homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["0", "0", "0"]);
  });

  it("withholds invalid or higher-dimensional families without returning a truncated complex", () => {
    expect(preview(3, [0, 1, 2, 7])).toEqual({ kind: "invalid" });
    expect(preview(4, [0, 8, 12, 14, 15])).toMatchObject({
      kind: "higher-dimensional", dimension: 3, longestChain: [{ id: "p0" }, { id: "p1" }, { id: "p2" }, { id: "p3" }],
    });
    expect(preview(6, [0, 32, 48, 56, 60, 62, 63])).toMatchObject({ kind: "higher-dimensional", dimension: 5 });
  });
});
