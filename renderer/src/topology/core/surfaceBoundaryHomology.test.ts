import { describe, expect, it } from "vitest";
import { TOPOLOGY_PRESET_BY_ID } from "../presets";
import { buildQuotientPipeline } from "../quotientBuilder";
import { buildCellularBoundaryOperatorsRelativeToEdges } from "./cellularBoundary";
import { computeBoundaryRelativeHomology, getCertifiedBoundaryComponents } from "./surfaceBoundaryHomology";

const preset = (id: string) => buildQuotientPipeline(TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram());

describe("homology relative to certified boundary components", () => {
  it("finds the spanning edge and relative face of the cylinder, and vanishes relative to either rim", () => {
    const { topologyObject, surfaceClassification, homology } = preset("cylinder");
    const sourceBefore = JSON.stringify(topologyObject);
    expect(getCertifiedBoundaryComponents(topologyObject, surfaceClassification)).toEqual([["qE0"], ["qE2"]]);
    const all = computeBoundaryRelativeHomology(topologyObject, surfaceClassification, "all");
    expect(all.status).toBe("exact");
    expect(all.value?.groups.map(({ notation }) => notation)).toEqual(["0", "Z", "Z"]);
    expect(all.value?.groups[1].generators[0]?.representative.coefficients).toEqual([{ cellId: "qE1", coefficient: "1" }]);
    expect(all.value?.groups[2].generators[0]?.representative.coefficients).toEqual([{ cellId: "qF0", coefficient: "1" }]);
    for (const component of [0, 1]) {
      const single = computeBoundaryRelativeHomology(topologyObject, surfaceClassification, component);
      expect(single.status).toBe("exact");
      expect(single.value?.groups.map(({ notation }) => notation)).toEqual(["0", "0", "0"]);
    }
    expect(JSON.stringify(topologyObject)).toBe(sourceBefore);
    expect(homology.value?.integer.groups[2].notation).toBe("0");
  });

  it("retains the Möbius band's signed face coefficient and detects order two in the surviving edge", () => {
    const { topologyObject, surfaceClassification } = preset("mobius_from_rectangle");
    expect(getCertifiedBoundaryComponents(topologyObject, surfaceClassification)).toEqual([["qE0", "qE2"]]);
    const operators = buildCellularBoundaryOperatorsRelativeToEdges(topologyObject.canonical, new Set(["qE0", "qE2"]));
    expect(operators.chainCellIds).toEqual({ c0: [], c1: ["qE1"], c2: ["qF0"] });
    expect(operators.boundary2.entries).toEqual([["2"]]);
    expect(operators.chainCondition.holds).toBe(true);
    const result = computeBoundaryRelativeHomology(topologyObject, surfaceClassification, "all");
    expect(result.status).toBe("exact");
    expect(result.value?.groups.map(({ notation }) => notation)).toEqual(["0", "Z/2Z", "0"]);
    expect(result.value?.groups[1].generators[0]).toMatchObject({
      kind: "torsion", order: "2", representative: { coefficients: [{ cellId: "qE1", coefficient: "1" }] },
    });
  });

  it("withholds closed, uncertified, stale, and unknown boundary selections", () => {
    const cylinder = preset("cylinder");
    for (const { topologyObject, surfaceClassification } of [preset("torus_square"), preset("dunce_cap")]) {
      expect(computeBoundaryRelativeHomology(topologyObject, surfaceClassification, "all")).toMatchObject({ status: "unsupported" });
      expect(computeBoundaryRelativeHomology(cylinder.topologyObject, surfaceClassification, "all")).toMatchObject({ status: "unsupported" });
    }
    expect(computeBoundaryRelativeHomology(cylinder.topologyObject, cylinder.surfaceClassification, 2)).toMatchObject({ status: "unsupported" });
  });
});
