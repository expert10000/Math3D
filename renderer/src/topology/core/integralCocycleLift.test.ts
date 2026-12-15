import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { buildQuotientPipeline } from "../quotientBuilder";
import { checkIntegralCocycleLift } from "./integralCocycleLift";

const fixture = (edges: string, faces: string) => {
  const built = buildQuotientPipeline(buildFiniteSourceDiagram({ kind: "cw", name: "Lift test", vertices: "v", edges, faces }));
  const operators = built.cellularBoundaryOperators.value!;
  const smith = built.homology.value!.integer.smith.boundary2;
  const check = (selected: string[]) => checkIntegralCocycleLift(operators, smith, selected.map((id) => built.edgeClassBySource[id]!));
  return { built, operators, smith, check };
};

describe("integral lifts of mod-2 cellular cocycles", () => {
  it("verifies the order-two obstruction 2 mod 4 for a fourfold face attachment", () => {
    const { check, built } = fixture("a v v", "f: a a a a");
    const [{ id: faceId }] = built.topologyObject.canonical.faces;
    expect(check(["a"])).toEqual({
      kind: "obstructed", residue: "2", modulus: "4",
      halfCoboundary: [{ cellId: faceId, coefficient: "2" }],
      witness: [{ cellId: faceId, coefficient: "1" }],
    });
    expect(check([])).toEqual({ kind: "lifted", cocycle: [] });
  });

  it("finds an integral correction of the 0/1 representative when a lift exists", () => {
    const { built, check, operators } = fixture("a v v\nb v v", "f: a a b b b b");
    const result = check(["b"]);
    if (result.kind !== "lifted") throw new Error("Missing integral lift.");
    expect(result.cocycle).toEqual([
      { cellId: built.edgeClassBySource.a, coefficient: "-2" }, { cellId: built.edgeClassBySource.b, coefficient: "1" },
    ]);
    const lift = new Map(result.cocycle.map(({ cellId, coefficient }) => [cellId, BigInt(coefficient)]));
    expect(operators.chainCellIds.c1.map((id) => Number((lift.get(id) ?? 0n) % 2n))).toEqual([0, 1]);
    expect(operators.boundary2.entries.reduce((sum, row, edge) =>
      sum + BigInt(row[0]!) * (lift.get(operators.chainCellIds.c1[edge]!) ?? 0n), 0n)).toBe(0n);
  });

  it("detects an obstruction using a combination of two faces in a changed Smith basis", () => {
    const { built, check, operators } = fixture("a v v\nb v v", "f: a a a a\ng: a a b b");
    const result = check(["a", "b"]);
    if (result.kind !== "obstructed") throw new Error("Missing Bockstein obstruction.");
    expect(result).toMatchObject({ modulus: "4", residue: "2" });
    expect(result.witness).toHaveLength(2);
    const witness = new Map(result.witness.map(({ cellId, coefficient }) => [cellId, BigInt(coefficient)]));
    const evaluate = (faceId: string) => witness.get(faceId) ?? 0n;
    for (const row of operators.boundary2.entries) {
      expect(row.reduce((sum, value, index) => sum + BigInt(value) * evaluate(operators.chainCellIds.c2[index]!), 0n) % 4n).toBe(0n);
    }
    const half = result.halfCoboundary;
    expect(half.map(({ cellId }) => cellId)).toEqual(built.topologyObject.canonical.faces.map(({ id }) => id));
    expect(BigInt(result.residue)).toBe((half.reduce((sum, term) =>
      sum + BigInt(term.coefficient) * evaluate(term.cellId), 0n) % 4n + 4n) % 4n);
  });

  it("reports the signed odd evaluation on the first offending face", () => {
    const { built, check } = fixture("a v v", "f: a^-1");
    expect(check(["a"])).toEqual({
      kind: "not-cocycle", faceId: built.topologyObject.canonical.faces[0]!.id, evaluation: "-1",
    });
  });

  it("handles a complex without faces and rejects unknown edges or a mismatched reduction", () => {
    const graph = fixture("a v v", "");
    expect(graph.check(["a"])).toEqual({ kind: "lifted", cocycle: [{ cellId: graph.built.edgeClassBySource.a, coefficient: "1" }] });
    const cw = fixture("a v v", "f: a a a a");
    expect(() => checkIntegralCocycleLift(cw.operators, cw.smith, ["stale"])).toThrow("Unknown canonical edge");
    expect(() => checkIntegralCocycleLift(cw.operators, { ...cw.smith, rightTransform: [["0"]] }, ["qE0"]))
      .toThrow("could not be verified");
  });
});
