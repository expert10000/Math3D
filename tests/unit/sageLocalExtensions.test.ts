import { describe, expect, it } from "vitest";
import { addMath3DProjectAlgebraEvidence, algebraOperationsFor, buildAlgebraOperationRequest,
  createAlgebraObjectRecord, createMath3DProject, createMixedWorkspaceDocument,
  createProjectAlgebraEvidence, createProjectAlgebraObjectId, parseMath3DProject,
  parseProjectAlgebraEvidence, serializeMath3DProject, structuralHash, summarizeSageLocalExtensionPrimes,
  translateSageLocalExtensionPolynomial, upsertMath3DProjectAlgebraObject,
} from "../../packages/core/src/index";
import inert from "../fixtures/sage-local-x2minus5-p3-sage95.json";
import ramified from "../fixtures/sage-local-x2minus5-p5-sage95.json";
import split from "../fixtures/sage-local-x2minus5-p11-sage95.json";

const setup = (constant = "-5", linear = "0") => {
  let project = createMath3DProject(createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [],
    results: [], artifacts: [], relations: [], committedSelection: null, constructions: [] }),
  { stableKey: `sage-g03-${constant}-${linear}`, title: "Local quadratic models" });
  const q = createAlgebraObjectRecord({ id: createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = upsertMath3DProjectAlgebraObject(project, q);
  const k = createAlgebraObjectRecord({ id: createProjectAlgebraObjectId(project.identity.id, "K"),
    revision: 1, label: "K", definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
      definingPolynomial: [constant, linear, "1"], generator: "a" } });
  project = upsertMath3DProjectAlgebraObject(project, k);
  return { project, q, k, target: { objectId: k.id, revision: 1 } };
};

describe("SAGE-G03 quadratic local extensions", () => {
  it("summarizes all ten supported odd primes using the field discriminant", () => {
    const { project, target } = setup();
    const summary = summarizeSageLocalExtensionPrimes(project, target);
    expect(summary.fieldDiscriminant).toBe("5");
    expect(summary.rows.map(({ prime }) => prime)).toEqual([3, 5, 7, 11, 13, 17, 19, 23, 29, 31]);
    expect(summary.rows.filter(({ prime }) => [3, 5, 11].includes(prime))).toEqual([
      { prime: 3, splitting: "inert", branchDegrees: [[1, 2]], localModelAvailable: true },
      { prime: 5, splitting: "ramified", branchDegrees: [[2, 1]], localModelAvailable: true },
      { prime: 11, splitting: "split", branchDegrees: [[1, 1], [1, 1]], localModelAvailable: true },
    ]);
    const imaginary = setup("1");
    expect(summarizeSageLocalExtensionPrimes(imaginary.project, imaginary.target)).toMatchObject({
      fieldDiscriminant: "-4",
      rows: expect.arrayContaining([{ prime: 5, splitting: "split", branchDegrees: [[1, 1], [1, 1]], localModelAvailable: true }]),
    });
  });

  it("offers the squarefree model for an inert prime dividing the index and keeps split and ramified primes blocked", () => {
    const { project, target } = setup("-45");
    const summary = summarizeSageLocalExtensionPrimes(project, target);
    expect(summary.fieldDiscriminant).toBe("5");
    expect(summary.rows[0]).toEqual({ prime: 3, splitting: "inert", branchDegrees: [[1, 2]],
      localModelAvailable: true, usesSquarefreeGenerator: true });
    expect(summary.rows.find(({ prime }) => prime === 11)).toMatchObject({ splitting: "split", localModelAvailable: true });
    for (const [constant, prime, splitting] of [["-605", 11, "split"], ["-125", 5, "ramified"]] as const) {
      const { project: blockedProject, target: blockedTarget } = setup(constant);
      expect(summarizeSageLocalExtensionPrimes(blockedProject, blockedTarget).rows.find((row) => row.prime === prime))
        .toMatchObject({ splitting, localModelAvailable: false });
      expect(() => buildAlgebraOperationRequest(blockedProject, blockedTarget, "sage.numberField.localExtensions", "docker",
        { prime, precision: 8 })).toThrow(/power-basis index/);
    }
  });

  it.each([
    { polynomial: ["-45", "0", "1"], offset: "0", denominator: 1, residue: "0" },
    { polynomial: ["-44", "-2", "1"], offset: "1", denominator: 1, residue: "1" },
    { polynomial: ["-11", "-1", "1"], offset: "1", denominator: 2, residue: "2" },
  ] as const)("checks and reopens the squarefree local relation for $polynomial", ({ polynomial, offset, denominator, residue }) => {
    const { project, k, target } = setup(polynomial[0], polynomial[1]);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 3, precision: 8 });
    const inertGenerator = { radicand: "5", multiplier: "3", offset, denominator };
    const result = { ...inert, target, targetHash: k.contentHash, polynomial, inertGenerator,
      branches: [{ ...inert.branches[0], generatorResidue: residue }] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: `sage-g03-squarefree-${residue}`,
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.find(({ id }) => id === k.id)?.revisions[0]).toEqual(k);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    const { inertGenerator: _omitted, ...withoutRelation } = result;
    for (const forged of [withoutRelation, { ...result, inertGenerator: { ...inertGenerator, multiplier: "4" } },
      { ...result, inertGenerator: { ...inertGenerator, radicand: "2" } },
      { ...result, branches: [{ ...result.branches[0], generatorResidue: "3" }] }]) {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(/Inert generator relation/);
    }
  });

  it.each([
    { polynomial: ["-1", "-1", "1"], shift: 3, localPolynomial: ["5", "5", "1"] },
    { polynomial: ["-4", "2", "1"], shift: 4, localPolynomial: ["20", "10", "1"] },
  ] as const)("checks and reopens the ramified generator shift $shift", ({ polynomial, shift, localPolynomial }) => {
    const { project, k, target } = setup(polynomial[0], polynomial[1]);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 5, precision: 8 });
    const result = { ...ramified, target, targetHash: k.contentHash, polynomial, generatorShift: shift,
      branches: [{ ...ramified.branches[0], generatorResidue: String(shift) }] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: `sage-g03-shift-${shift}`,
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.find(({ id }) => id === k.id)?.revisions[0]).toEqual(k);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    expect(translateSageLocalExtensionPolynomial(polynomial, shift)).toEqual(localPolynomial);
    for (const forged of [{ ...result, generatorShift: 2 }, { ...result, generatorShift: 0 },
      { ...result, generatorShift: shift + 5 }, { ...result, branches: [{ ...result.branches[0], generatorResidue: "0" }] }]) {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(/generator shift/);
    }
  });

  for (const [prime, fixture, splitting, degrees] of [
    [3, inert, "inert", [[1, 2]]],
    [5, ramified, "ramified", [[2, 1]]],
    [11, split, "split", [[1, 1], [1, 1]]],
  ] as const) it(`checks ${splitting} p=${prime} and independently reopens its evidence`, () => {
    const { project, q, k, target } = setup();
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime, precision: 8 });
    const result = { ...fixture, target, targetHash: k.contentHash };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "9.5", backend: "docker", jobId: `sage-g03-p${prime}`,
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.find((entry) => entry.id === q.id)?.revisions[0]).toEqual(q);
    expect(reopened.algebraObjects?.find((entry) => entry.id === k.id)?.revisions[0]).toEqual(k);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    expect(reopened.algebraEvidence?.[0].certificate?.runtime.sageVersion).toBe("9.5");
    expect(result.branches.map((branch) => [branch.ramificationIndex, branch.residueDegree])).toEqual(degrees);
    expect(result.branches.reduce((sum, branch) => sum + branch.localDegree, 0)).toBe(2);
  });

  it("rejects forged e/f, residue order, split root, pinned field and unsupported primes", () => {
    const { project, k, target } = setup();
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 11, precision: 8 });
    const result = { ...split, target, targetHash: k.contentHash };
    const runtime = { engine: "sagemath" as const, version: "9.5", backend: "docker" as const,
      jobId: "sage-g03-forged", elapsedMs: 1, warnings: [] };
    const forged = (branch: Record<string, unknown>) => ({ ...result,
      branches: [{ ...result.branches[0], ...branch }, result.branches[1]] });
    for (const branch of [{ ramificationIndex: 2 }, { residueOrder: 121 }, { rootResidue: "4" }])
      expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
        forged(branch), runtime)).toThrow();
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result, runtime);
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
      { ...result, generatorShift: 4 }, runtime)).toThrow(/generator shift/);
    expect(() => parseProjectAlgebraEvidence({ ...evidence, request: { ...request,
      params: { ...request.params, prime: 5 } } }, project.identity.id, project.algebraObjects!)).toThrow();
    for (const prime of [2, 9, 37])
      expect(() => buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
        { prime, precision: 8 })).toThrow(/odd prime/);
    const gate = algebraOperationsFor(project, target, [{ backend: "docker", available: true,
      operations: ["number-field.prime-decomposition"] }])
      .find((item) => item.definition.id === "sage.numberField.localExtensions")!;
    expect(gate.readyBackend).toBeNull();
    expect(gate.runtimeReason).toContain("number-field.local-extensions");
  });
});
