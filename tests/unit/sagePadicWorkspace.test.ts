import { describe, expect, it } from "vitest";
import { addMath3DProjectAlgebraEvidence, algebraOperationsFor, buildAlgebraOperationRequest, compareSingularHenselRoots,
  createAlgebraObjectRecord, createMath3DProject, createMixedWorkspaceDocument,
  createProjectAlgebraEvidence, createProjectAlgebraObjectId, parseMath3DProject,
  formatSagePadicEntry, formatSagePadicHensel, parsePadicRationalText, parseProjectAlgebraEvidence,
  sagePadicHenselEntry, scanHenselSeeds, serializeMath3DProject, structuralHash,
  upsertMath3DProjectAlgebraObject, type SagePadicEntry, type SagePadicResult,
  type SagePadicSingularRoots } from "../../packages/core/src/index";
import zp from "../../renderer/src/features/sageLab/examples/sage-padic-zp-sage95.json";
import examples from "../../renderer/src/features/sageLab/examples/sage-padic-examples-sage109.json";
import qp from "../fixtures/sage-padic-qp-sage95.json";

const setup = (kind: "integer-ring" | "rational-field") => {
  let project = createMath3DProject(createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [],
    results: [], artifacts: [], relations: [], committedSelection: null, constructions: [] }),
  { stableKey: `sage-g02-${kind}`, title: "p-adic precision" });
  const record = createAlgebraObjectRecord({ id: createProjectAlgebraObjectId(project.identity.id, kind),
    revision: 1, label: kind === "integer-ring" ? "ZZ" : "QQ", definition: { kind } });
  project = upsertMath3DProjectAlgebraObject(project, record);
  return { project, record, target: { objectId: record.id, revision: 1 } };
};

describe("SAGE-G02 precision-explicit p-adic studies", () => {
  it("finds all simple and singular residue classes of one polynomial", () => {
    expect(scanHenselSeeds(["0", "0", "-1", "1"], 3, 3)).toEqual([
      { seed: 0, kind: "singular", checkedPrecision: 3, modulus: "27", rootResidues: ["0", "9", "18"] },
      { seed: 1, kind: "simple", checkedPrecision: 3, modulus: "27", rootResidues: ["1"] },
    ]);
  });

  it("reports the last complete capped level and the first complete level with no lift", () => {
    expect(scanHenselSeeds(["0", "0", "1"], 31, 6)).toEqual([{
      seed: 0, kind: "capped", checkedPrecision: 3, modulus: "29791",
      rootResidues: Array.from({ length: 31 }, (_, index) => String(index * 961)),
    }]);
    expect(scanHenselSeeds(["-3", "0", "1"], 3, 6)).toEqual([
      { seed: 0, kind: "no-lift", checkedPrecision: 2, modulus: "9", rootResidues: [] },
    ]);
    expect(scanHenselSeeds(["1", "0", "1"], 3, 6)).toEqual([]);
  });

  it("keeps the existing polynomial and precision bounds without rounding large moduli", () => {
    expect(scanHenselSeeds(["-1", "1"], 31, 16)).toEqual([
      { seed: 1, kind: "simple", checkedPrecision: 16, modulus: String(31n ** 16n), rootResidues: ["1"] },
    ]);
    expect(() => scanHenselSeeds(["0", "1"], 9, 3)).toThrow(/prime/);
    expect(() => scanHenselSeeds(["0", "1"], 3, 17)).toThrow(/precision/);
    expect(() => scanHenselSeeds(["0", "0"], 3, 3)).toThrow(/leading coefficient/);
    expect(() => scanHenselSeeds(["1000000", "1"], 3, 3)).toThrow(/6 digits/);
  });

  it.each(Object.entries(examples))("validates the bundled %s example", (name, example) => {
    const { project, record, target } = setup(example.domain === "Zp" ? "integer-ring" : "rational-field");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: example.prime, precision: example.precision, a: example.entries.a.source, b: example.entries.b.source,
      hensel: null,
    });
    const result = { ...example, target, targetHash: record.contentHash };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.9", backend: "docker", jobId: name, elapsedMs: 1, warnings: [] });
    expect(evidence.result).toEqual(result);
  });

  it("checks Z7 precision loss, Hensel root and independent Project reopen", () => {
    const { project, record, target } = setup("integer-ring");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 7, precision: 6, a: parsePadicRationalText("3"), b: parsePadicRationalText("4"),
      hensel: { coefficients: ["-2", "0", "1"], seed: 3 } });
    const result = { ...zp, target, targetHash: record.contentHash };
    const runtime = { engine: "sagemath" as const, version: "9.5", backend: "docker" as const,
      jobId: "sage-g02-zp", elapsedMs: 1, warnings: [] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result, runtime);
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.[0].revisions[0]).toEqual(record);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    expect(reopened.algebraEvidence?.[0].certificate?.runtime.sageVersion).toBe("9.5");
    expect(result.entries.sum).toMatchObject({ absolutePrecision: 6, relativePrecision: 5,
      valuation: 1, precisionLost: true });
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
      { ...result, entries: { ...result.entries, sum: { ...result.entries.sum, relativePrecision: 6 } } }, runtime))
      .toThrow(/precision labels/);
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
      { ...result, hensel: { ...result.hensel, rootResidue: "3" } }, runtime)).toThrow(/Hensel root/);
    expect(() => parseProjectAlgebraEvidence({ ...evidence, request: { ...request,
      params: { ...request.params, targetHash: `sha256:${"0".repeat(64)}` } } },
    project.identity.id, project.algebraObjects!)).toThrow(/pinned/);
  });

  it("keeps Q5 negative valuation and uncertain cancellation distinct from exact source zero", () => {
    const { project, record, target } = setup("rational-field");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 5, precision: 8, a: parsePadicRationalText("1/5"), b: parsePadicRationalText("-1/5"),
      hensel: null });
    const result = { ...qp, target, targetHash: record.contentHash };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "9.5", backend: "docker", jobId: "sage-g02-qp",
        elapsedMs: 1, warnings: [] });
    expect(evidence.result).toEqual(result);
    expect(result.entries.a).toMatchObject({ valuation: -1, absolutePrecision: 7, relativePrecision: 8 });
    expect(result.entries.sum).toMatchObject({ zeroStatus: "undetermined", absolutePrecision: 7,
      source: { numerator: "0", denominator: "1" } });
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "private",
      { prime: 5, precision: 8, a: parsePadicRationalText("1/5"), b: parsePadicRationalText("1"),
        hensel: null })).toThrow(/not available/);
  });

  it("rejects composite primes, nonintegral Zp inputs, bad Hensel seeds and unavailable runtime", () => {
    const { project, target } = setup("integer-ring");
    const args = { prime: 7, precision: 6, a: parsePadicRationalText("3"),
      b: parsePadicRationalText("4"), hensel: null };
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker",
      { ...args, prime: 9 })).toThrow(/p-adic/);
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker",
      { ...args, a: parsePadicRationalText("1/7") })).toThrow(/integral/);
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker",
      { ...args, hensel: { coefficients: ["-2", "0", "1"], seed: 2 } })).toThrow(/root modulo p/);
    expect(() => parsePadicRationalText("2/4")).toThrow(/reduced/);
    const gate = algebraOperationsFor(project, target, [{ backend: "docker", available: true,
      operations: ["number-theory.gcd"] }]).find((item) => item.definition.id === "sage.numberTheory.padic")!;
    expect(gate.readyBackend).toBeNull();
    expect(gate.runtimeReason).toContain("number-theory.padic");
  });

  it("rejects a consistent-looking extra digit after addition loses precision", () => {
    const { project, record, target } = setup("integer-ring");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 7, precision: 6, a: parsePadicRationalText("3"), b: parsePadicRationalText("4"), hensel: null });
    const result = { ...zp, target, targetHash: record.contentHash, hensel: null,
      entries: { ...zp.entries, sum: { ...zp.entries.sum, absolutePrecision: 7, relativePrecision: 6,
        digits: [1, 0, 0, 0, 0, 0], precisionLost: false, text: "7 + O(7^7)" } } };
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "inflated-sum",
        elapsedMs: 1, warnings: [] })).toThrow(/precision propagation/);
  });

  it("rejects exact-zero and inflated cutoff claims for finite cancellation on import", () => {
    const { project, record, target } = setup("rational-field");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 5, precision: 8, a: parsePadicRationalText("1/5"), b: parsePadicRationalText("-1/5"), hensel: null });
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
      { ...qp, target, targetHash: record.contentHash }, { engine: "sagemath", version: "10.10",
        backend: "docker", jobId: "cancelled-sum", elapsedMs: 1, warnings: [] });
    for (const patch of [
      { zeroStatus: "exact-zero", absolutePrecision: null, relativePrecision: 0,
        digits: [], valuation: null, precisionLost: false, text: "0" },
      { absolutePrecision: 8, text: "O(5^8)" },
    ]) {
      const saved = addMath3DProjectAlgebraEvidence(project, evidence);
      const forged = JSON.parse(serializeMath3DProject(saved));
      const item = forged.algebraEvidence[0];
      Object.assign(item.result.entries.sum, patch);
      item.resultHash = structuralHash(item.result);
      delete item.certificate; // Legacy evidence still needs the mathematical checks.
      expect(() => parseProjectAlgebraEvidence(item, project.identity.id, project.algebraObjects!))
        .toThrow(/precision propagation/);
      expect(() => parseMath3DProject(JSON.stringify(forged))).toThrow();
    }
  });

  it("does not accept an arbitrarily reduced precision for an exact operand", () => {
    const { project, record, target } = setup("integer-ring");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 7, precision: 6, a: parsePadicRationalText("3"), b: parsePadicRationalText("4"), hensel: null });
    const result = { ...zp, target, targetHash: record.contentHash, hensel: null,
      entries: { ...zp.entries, a: { ...zp.entries.a, absolutePrecision: 5, relativePrecision: 5,
        digits: [3, 0, 0, 0, 0], precisionLost: true } } };
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "truncated-operand",
        elapsedMs: 1, warnings: [] })).toThrow(/precision propagation/);
  });

  it("derives displays from checked digits and preserves untrusted worker text as evidence", () => {
    const { project, record, target } = setup("integer-ring");
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 7, precision: 6, a: parsePadicRationalText("3"), b: parsePadicRationalText("4"),
      hensel: { coefficients: ["-2", "0", "1"], seed: 3 } });
    const result = { ...zp, target, targetHash: record.contentHash,
      entries: { ...zp.entries, sum: { ...zp.entries.sum, text: "999 + O(7^100)" } },
      hensel: { ...zp.hensel, text: "999 + O(7^100)" } };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "display-text",
        elapsedMs: 1, warnings: [] });
    const saved = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    const checked = saved.algebraEvidence![0].result as SagePadicResult;
    expect(checked).toEqual(result);
    expect(formatSagePadicEntry(checked.entries.sum, 7)).toBe("7 + O(7^6)");
    if (!checked.hensel || !("rootResidue" in checked.hensel)) throw new Error("Expected a saved simple Hensel lift.");
    expect(formatSagePadicHensel(checked.hensel, 7)).toBe(zp.hensel.text);
    expect(formatSagePadicEntry(qp.entries.a as SagePadicEntry, 5)).toBe("5^-1 + O(5^7)");
    expect(formatSagePadicEntry(qp.entries.sum as SagePadicEntry, 5)).toBe("O(5^7)");
    expect(formatSagePadicEntry(examples["exact-zero"].entries.a as SagePadicEntry, 7)).toBe("0");
    expect(formatSagePadicHensel({ ...zp.hensel, rootResidue: "0", zeroStatus: "undetermined",
      relativePrecision: 0 }, 7)).toBe("O(7^6)");
  });

  it("extracts a non-unit Hensel root with digits aligned to its valuation", () => {
    const root = { ...zp.hensel, coefficients: ["-1519", "1"], seed: 0, rootResidue: "1519",
      relativePrecision: 4, zeroStatus: "known-nonzero" as const };
    expect(sagePadicHenselEntry(root, 7)).toEqual({ zeroStatus: "known-nonzero", valuation: 2,
      absolutePrecision: 6, relativePrecision: 4, digits: [3, 4, 0, 0] });
    expect(formatSagePadicHensel(root, 7)).toBe("3*7^2 + 4*7^3 + O(7^6)");
  });

  it("preserves a complete singular residue level and rejects omitted candidates", () => {
    const { project, record, target } = setup("integer-ring");
    const coefficients = ["0", "0", "0", "0", "1"];
    const zero = examples["exact-zero"].entries.a;
    const request = buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker", {
      prime: 31, precision: 6, a: zero.source, b: zero.source, hensel: { coefficients, seed: 0 },
    });
    const hensel = { kind: "singular", coefficients, seed: 0, checkedPrecision: 2, modulus: "961",
      rootResidues: Array.from({ length: 31 }, (_, index) => String(index * 31)) };
    const result = { ...zp, target, targetHash: record.contentHash, prime: 31,
      entries: { a: zero, b: zero, sum: zero, product: zero }, hensel };
    const runtime = { engine: "sagemath" as const, version: "10.10", backend: "docker" as const,
      jobId: "singular-level", elapsedMs: 1, warnings: [] };
    const save = (root: unknown) => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!,
      request, { ...result, hensel: root }, runtime);
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, save(hensel))));
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    for (const forged of [{ ...hensel, rootResidues: hensel.rootResidues.slice(1) },
      { ...hensel, checkedPrecision: 6 }, { ...hensel, modulus: "31" }]) {
      expect(() => save(forged)).toThrow(/checked complete levels/);
    }
  });

  it.each([
    { constant: "0", precision: 4, residues: [0, 9, 18, 27, 36, 45, 54, 63, 72],
      statuses: ["ambiguous", "none", "none"] },
    { constant: "-9", precision: 4, residues: [3, 24, 30, 51, 57, 78],
      statuses: ["none", "certified", "certified"] },
    { constant: "-81", precision: 5, residues: Array.from({ length: 9 }, (_, index) =>
      [9 + index * 27, 18 + index * 27]).flat(), statuses: ["ambiguous", "none", "none"] },
    { constant: "-18", precision: 3, residues: [], statuses: ["none", "none", "none"] },
  ])("compares the singular seed of the quadratic with constant $constant", ({ constant, precision, residues, statuses }) => {
    const earlier: SagePadicSingularRoots = { kind: "singular", coefficients: [constant, "0", "1"], seed: 0,
      checkedPrecision: 2, modulus: "9", rootResidues: ["0", "3", "6"] };
    const later: SagePadicSingularRoots = { ...earlier, checkedPrecision: precision, modulus: String(3 ** precision),
      rootResidues: residues.map(String) };
    const matches = compareSingularHenselRoots(earlier, later, 3);
    expect(matches.map((row) => row.status)).toEqual(statuses);
    for (const row of matches) {
      expect([...row.groups.flatMap((group) => group.residues), ...row.unresolved.map(({ residue }) => residue)].sort())
        .toEqual([...row.matches].sort());
    }
    if (constant === "-81") {
      expect(matches[0].groups).toEqual(["9", "18"].map((residue) => ({
        derivativeOrder: 2, classResidue: residue, classPrecision: 3, agreementResidue: residue, agreementPrecision: 3,
        residues: Array.from({ length: 9 }, (_, index) => String(Number(residue) + 27 * index)),
      })));
      expect(matches[0].unresolved).toEqual([]);
    }
    if (constant === "-9") {
      expect(matches[1].groups[0]).toMatchObject({ classResidue: "3", classPrecision: 2,
        agreementResidue: "3", agreementPrecision: 3, residues: ["3", "30", "57"] });
    }
    if (constant === "0") {
      expect(matches[0].groups).toEqual([]);
      expect(matches[0].unresolved).toHaveLength(9);
      expect(matches[0].unresolved).toEqual(expect.arrayContaining([
        { residue: "0", reason: "zero-derivative" },
        { residue: "9", reason: "low-precision", derivativeOrder: 2, requiredPrecision: 5 },
      ]));
    }
  });

  it("leaves certified roots unresolved for an earlier class finer than the guaranteed agreement", () => {
    const earlier: SagePadicSingularRoots = { kind: "singular", coefficients: ["-81", "0", "1"], seed: 0,
      checkedPrecision: 4, modulus: "81", rootResidues: Array.from({ length: 9 }, (_, index) => String(index * 9)) };
    const later: SagePadicSingularRoots = { ...earlier, checkedPrecision: 5, modulus: "243",
      rootResidues: Array.from({ length: 9 }, (_, index) => [9 + index * 27, 18 + index * 27]).flat().map(String) };
    const row = compareSingularHenselRoots(earlier, later, 3).find((match) => match.residue === "9");
    expect(row).toMatchObject({ status: "ambiguous", groups: [], unresolved: [9, 90, 171].map((residue) => ({
      residue: String(residue), reason: "short-agreement", agreementPrecision: 3,
    })) });
  });
});
