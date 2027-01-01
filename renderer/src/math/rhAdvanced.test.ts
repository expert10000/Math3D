import { describe, expect, it } from "vitest";
import {
  createRHManifest, createRHProofExplorerReference, defaultRHStudy, readRHManifest,
  rhCandidateResidual, rhExplicitPsi, rhFunctionalFactors, rhGramPoint,
  validRHCandidateSource, validRHPrecisionProbe, validRHPrecisionGrid,
} from "@math3d/core";

describe("RH research profiles", () => {
  it("binds an imported grid to its exact lattice and rejects swapped cells or spurious poles", () => {
    const receipt = { format: "math3d.rh-precision-grid", version: 1, provider: "mpmath 1.3.0", evidence: "numerical",
      size: 2, digits: 24, bounds: ["0","1","0","1"], cells: [
        {sigma:"0", t:"1", status:"ok", re:"0.1", im:"0.2"}, {sigma:"1", t:"1", status:"ok", re:"0.3", im:"0.4"},
        {sigma:"0", t:"0", status:"ok", re:"-0.5", im:"0.0"}, {sigma:"1", t:"0", status:"pole"},
      ]};
    expect(validRHPrecisionGrid(receipt)).toBe(true);
    expect(validRHPrecisionGrid({...receipt, cells:[...receipt.cells].reverse()})).toBe(false);
    expect(validRHPrecisionGrid({...receipt, bounds:["0","2","0","1"]})).toBe(false);
    expect(validRHPrecisionGrid({...receipt, evidence:"certified"})).toBe(false);
  });
  it("reopens bounded Gram and truncation selections and rejects invalid settings", () => {
    const state = { ...defaultRHStudy("RH-S14"), zeroPairs: 3 };
    expect(readRHManifest(createRHManifest(state))?.state.zeroPairs).toBe(3);
    expect(() => createRHManifest({ ...state, zeroPairs: 7 })).toThrow();
    expect(() => createRHManifest({ ...state, gramIndex: 1 })).toThrow();
    const gram = { ...defaultRHStudy("RH-S10"), gramIndex: -1 };
    expect(readRHManifest(createRHManifest(gram))?.state.gramIndex).toBe(-1);
  });
  it("matches local 60-digit mpmath Gram and completed-xi fixtures", () => {
    for (const [index, t, z] of [[-1, 9.666908056130192, -1.5318206737837005],
      [0, 17.845599540410861, 2.3401816684967318], [10, 54.675237446853256, 2.9123904507961765]]) {
      const gram = rhGramPoint(index)!;
      expect(gram.t).toBeCloseTo(t, 11);
      expect(gram.hardy.status === "ok" && gram.hardy.value.re).toBeCloseTo(z, 10);
      expect(gram.thetaResidual).toBeCloseTo(0, 11);
    }
    expect(rhGramPoint(.5)).toBeNull();
    const factors = rhFunctionalFactors({ re: .4, im: 3 });
    expect(factors.xi.sample.status === "ok" && factors.xi.sample.value.re).toBeCloseTo(.40322274581216047, 11);
    expect(factors.xi.sample.status === "ok" && factors.xi.sample.value.im).toBeCloseTo(-.005674035673943597, 11);
    expect(factors.xiResidual).toBeLessThan(1e-12);
    expect(rhFunctionalFactors({ re: -2, im: 3 }).xiResidual).toBeNull();
  });

  it("matches an independent two-pair explicit sum and uses the half jump", () => {
    const result = rhExplicitPsi(10, 2)!;
    expect(result.measuredPsi).toBeCloseTo(7.832014180505469, 11);
    expect(result.approximation).toBeCloseTo(8.046347581184464, 11);
    expect(rhExplicitPsi(8, 6)).toMatchObject({ atJump: true, finiteZeroPairs: 6 });
    expect(rhExplicitPsi(8, 6)!.measuredPsi).toBeCloseTo(2.5 * Math.log(2) + Math.log(3 * 5 * 7), 12);
    expect(rhExplicitPsi(1, 6)).toBeNull();
  });

  it("keeps candidate and independent provider imports exact and approximate", () => {
    const candidateSource = { format: "math3d.rh-candidates", version: 1, source: "User-supplied ordinates",
      rows: [{ id: "first", re: "1/2", im: "14.13472514173469379" }] } as const;
    expect(validRHCandidateSource(candidateSource)).toBe(true);
    expect(validRHCandidateSource({ ...candidateSource, rows: [
      ...candidateSource.rows, { id: "duplicate", re: "0.5", im: candidateSource.rows[0].im },
    ] })).toBe(false);
    const value = rhCandidateResidual(candidateSource.rows[0]);
    expect(value.status === "ok" && value.modulus).toBeLessThan(1e-10);
    const precisionProbe = { format: "math3d.rh-precision-probe", version: 1, provider: "mpmath 1.3.0", digits: 24,
      sigma: "1/2", t: "141/10", re: "0.00469840018348913540491890", im: "-0.0270582823742507728819805" } as const;
    expect(validRHPrecisionProbe(precisionProbe)).toBe(true);
    expect(validRHPrecisionProbe({ ...precisionProbe, status: "certified" })).toBe(false);
    const state = { ...defaultRHStudy("RH-S09"), candidateSource, precisionProbe };
    expect(readRHManifest(createRHManifest(state))?.state).toEqual(state);
  });

  it("binds a declaration from an archived reference while retaining unverified experiment status", () => {
    const ref = createRHProofExplorerReference({
      repository: "research/example", revision: "a".repeat(40), volume: "II", chapterId: "RH-F05",
      leanSource: { path: "Lean/Source.lean", sha256: "b".repeat(64) },
      chapterCertificate: { path: "receipts/Source.json", sha256: "c".repeat(64) },
      declaration: { name: "Riemann.zero_symmetry", axiomsA: ["propext"], axiomsO: [] },
    });
    expect(readRHManifest(createRHManifest(defaultRHStudy("RH-S13"), null, ref))).toMatchObject({
      theoremId: "Riemann.zero_symmetry", formalStatus: "unverified", leanEvidence: "NOT_RUN",
    });
  });
});
