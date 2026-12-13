import { describe, expect, it } from "vitest";
import { addMath3DProjectAlgebraEvidence, buildAlgebraOperationRequest,
  createAlgebraObjectRecord, createMath3DProject, createMixedWorkspaceDocument,
  createProjectAlgebraEvidence, createProjectAlgebraObjectId, parseMath3DProject,
  parseProjectAlgebraEvidence, quadraticPrimeSplitting, serializeMath3DProject, structuralHash,
  upsertMath3DProjectAlgebraObject } from "../../packages/core/src/index";
import { createSageRecipeStarter } from "../../renderer/src/features/sageLab/sageRecipeStarter";

const setup = (constant = "-5") => {
  let project = createMath3DProject(createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
    artifacts: [], relations: [], committedSelection: null, constructions: [] }),
  { stableKey: "sage-d02-d04", title: "Quadratic arithmetic" });
  const q = createAlgebraObjectRecord({ id: createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = upsertMath3DProjectAlgebraObject(project, q);
  const k = createAlgebraObjectRecord({ id: createProjectAlgebraObjectId(project.identity.id, "K"),
    revision: 1, label: "K", definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
      definingPolynomial: [constant, "0", "1"], generator: "a" } });
  project = upsertMath3DProjectAlgebraObject(project, k);
  return { project, q, k, target: { objectId: k.id, revision: 1 } as const };
};
const runtime = (jobId: string) => ({ engine: "sagemath" as const, version: "9.5", backend: "docker" as const,
  jobId, elapsedMs: 12, warnings: [] });

describe("SAGE-D02–D04 shared number-field operations", () => {
  it("checks exact norm, trace, embeddings, degree consistency and pinned evidence reopen", () => {
    const { project, k, target } = setup();
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.elementDossier", "docker",
      { element: ["1", "1"] });
    const result = { format: "math3d.sage-number-field-result", schemaVersion: 1,
      operation: "sage.numberField.elementDossier", target, definitionHash: k.contentHash,
      element: ["1", "1"], norm: "-4", trace: "2", baseDegree: 1, relativeDegree: 2,
      absoluteDegree: 2, basis: ["1", "a"], embeddings: [
        { index: 0, generatorImage: "√5", elementImage: "1 + √5" },
        { index: 1, generatorImage: "-√5", elementImage: "1 - √5" },
      ] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      runtime("d03-1"));
    const saved = addMath3DProjectAlgebraEvidence(project, evidence);
    const reopened = parseMath3DProject(serializeMath3DProject(saved));
    expect(reopened.algebraEvidence?.[0]).toEqual(evidence);
    expect(reopened.algebraObjects?.find((item) => item.id === k.id)?.revisions[0]).toEqual(k);
    expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
      { ...result, norm: "4" }, runtime("d03-forged"))).toThrow(/disagree/);
    const forged: any = structuredClone(evidence);
    forged.request.params.field.objects[0].definition.kind = "integer-ring";
    expect(() => parseProjectAlgebraEvidence(forged, project.identity.id, project.algebraObjects!)).toThrow();
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberField.elementDossier", "docker",
      { element: ["01", "1"] })).toThrow(/canonical/);
  });

  it("checks inert, ramified and split prime factors and rejects false decomposition", () => {
    const { project, k, target } = setup();
    const expected = [[2, "inert", [{ ideal: "(2)", ramificationIndex: 1, residueDegree: 2, norm: "4" }]],
      [5, "ramified", [{ ideal: "(a)", ramificationIndex: 2, residueDegree: 1, norm: "5" }]],
      [11, "split", [{ ideal: "P1", ramificationIndex: 1, residueDegree: 1, norm: "11" },
        { ideal: "P2", ramificationIndex: 1, residueDegree: 1, norm: "11" }]]] as const;
    for (const [prime, splitting, factors] of expected) {
      const request = buildAlgebraOperationRequest(project, target, "sage.numberField.primeDecomposition", "docker",
        { prime });
      const result = { format: "math3d.sage-number-field-result", schemaVersion: 1,
        operation: "sage.numberField.primeDecomposition", target, definitionHash: k.contentHash,
        prime, splitting, factors, degreeCheck: 2 };
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
        runtime(`d04-${prime}`));
      expect(evidence.result).toEqual(result);
      expect(parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)))
        .algebraEvidence?.[0]).toEqual(evidence);
      expect(quadraticPrimeSplitting("5", prime)).toBe(splitting);
      expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
        { ...result, factors: [{ ...factors[0], norm: "1" }] }, runtime(`forged-${prime}`)))
        .toThrow(/Prime-ideal factors/);
    }
    expect(() => buildAlgebraOperationRequest(project, target, "sage.numberField.primeDecomposition", "docker",
      { prime: 9 })).toThrow(/prime from 2 to 97/);
  });

  it.each([
    { constant: "-5", prime: 11, coefficients: ["-4", "1"], denominator: "11", norm: "1/11",
      normValuation: -1, splitting: "split", valuations: [0, -1], e: 1, f: 1 },
    { constant: "-605", prime: 11, coefficients: ["-44", "1"], denominator: "121", norm: "1/11",
      normValuation: -1, splitting: "split", valuations: [0, -1], e: 1, f: 1 },
    { constant: "-5", prime: 2, coefficients: ["0", "1"], denominator: "2", norm: "-5/4",
      normValuation: -2, splitting: "inert", valuations: [-1], e: 1, f: 2 },
    { constant: "-5", prime: 5, coefficients: ["0", "1"], denominator: "5", norm: "-1/5",
      normValuation: -1, splitting: "ramified", valuations: [-1], e: 2, f: 1 },
    { constant: "-5", prime: 11, coefficients: ["0", "0"], denominator: "1", norm: "0",
      normValuation: "infinity", splitting: "split", valuations: ["infinity", "infinity"], e: 1, f: 1 },
  ] as const)("reopens exact element valuations at p=$prime for $coefficients over $denominator",
  ({ constant, prime, coefficients, denominator, norm, normValuation, splitting, valuations, e, f }) => {
    const { project, k, target } = setup(constant);
    const elementAtPrime = { coefficients, denominator };
    const operation = "sage.numberField.primeDecomposition";
    const request = buildAlgebraOperationRequest(project, target, operation, "docker", { prime, elementAtPrime });
    expect(request.params.elementAtPrime).toEqual(elementAtPrime);
    const factors = valuations.map((elementValuation, index) => ({ ideal: `P${index + 1}`,
      ramificationIndex: e, residueDegree: f, norm: String(prime ** f), elementValuation }));
    const result = { format: "math3d.sage-number-field-result", schemaVersion: 1, operation, target,
      definitionHash: k.contentHash, prime, splitting, factors, degreeCheck: 2,
      elementAtPrime: { ...elementAtPrime, norm, normValuation } };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      runtime(`d04-valuation-${prime}`));
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraEvidence?.[0]).toEqual(evidence);
    const reject = (forged: unknown, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    reject({ ...result, elementAtPrime: { ...result.elementAtPrime, norm: "7" } }, /norm does not match/);
    const forgedFactors = (elementValuation: number) => [{ ...factors[0], elementValuation }, ...factors.slice(1)];
    if (normValuation === "infinity")
      reject({ ...result, factors: forgedFactors(0) }, /infinite valuation/);
    else {
      reject({ ...result, factors: forgedFactors(1) }, /weighted valuations/);
      reject({ ...result, factors: forgedFactors(-20) }, /element denominator/);
    }
    expect(() => buildAlgebraOperationRequest(project, target, operation, "docker",
      { prime, elementAtPrime: { coefficients, denominator: "0" } })).toThrow(/denominator from 1 to 4096/);
  });

  it("creates a pinned reusable prime-decomposition recipe over the one Project field record", () => {
    const { project, k, target } = setup();
    const recipe = createSageRecipeStarter(project, target);
    expect(recipe.stages.map((item) => item.operation)).toEqual([
      "sage.algebra.reconstruct", "sage.numberField.elementDossier", "sage.numberField.primeDecomposition",
    ]);
    expect(recipe.stages[2].dependsOn).toEqual([{ stageId: "construct",
      outputSchema: "math3d.sage-algebra-reconstruction-result/v1" }]);
    expect(recipe.stages.every((item) => item.target.objectId === k.id && item.targetHash === k.contentHash)).toBe(true);
  });

  it.each([
    { constant: "-5", fundamentalUnit: { coefficients: ["1", "1"], denominator: "2" }, sample: {
      element: { coefficients: ["11", "5"], denominator: "2" }, status: "unit", norm: "-1", sign: 1, exponent: 5 } },
    { constant: "-5", fundamentalUnit: { coefficients: ["1", "1"], denominator: "2" }, sample: {
      element: { coefficients: ["1", "-1"], denominator: "2" }, status: "unit", norm: "-1", sign: -1, exponent: -1 } },
    { constant: "-605", fundamentalUnit: { coefficients: ["11", "1"], denominator: "22" }, sample: {
      element: { coefficients: ["121", "5"], denominator: "22" }, status: "unit", norm: "-1", sign: 1, exponent: 5 } },
    { constant: "-5", fundamentalUnit: { coefficients: ["1", "1"], denominator: "2" }, sample: {
      element: { coefficients: ["-21", "8"], denominator: "11" }, status: "nonintegral", norm: "1" } },
    { constant: "-5", fundamentalUnit: { coefficients: ["1", "1"], denominator: "2" }, sample: null },
  ] as const)("saves and rechecks real quadratic units for $constant with sample $sample",
  ({ constant, fundamentalUnit, sample }) => {
    const { project, k, target } = setup(constant);
    const operation = "sage.numberField.elementDossier";
    const request = buildAlgebraOperationRequest(project, target, operation, "docker", { unitStudy: sample?.element ?? null });
    const units = { fundamentalUnit, norm: -1, sample };
    const result = { format: "math3d.sage-number-field-result", schemaVersion: 1, operation, target,
      definitionHash: k.contentHash, units };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      runtime("d03-units"));
    expect(parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)))
      .algebraEvidence?.[0]).toEqual(evidence);
    const reject = (changed: unknown, reason: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: changed, resultHash: structuralHash(changed) },
        project.identity.id, project.algebraObjects!)).toThrow(reason);
    };
    reject({ ...result, units: { ...units, norm: 1 } }, /reported norm/);
    if (sample?.status === "unit") {
      reject({ ...result, units: { ...units, sample: { ...sample, exponent: sample.exponent + 1 } } }, /reconstruct/);
      reject({ ...result, units: { ...units, sample: { ...sample, sign: -sample.sign } } }, /reconstruct/);
    } else if (sample) {
      reject({ ...result, units: { ...units, sample: { ...sample, status: "integral-nonunit" } } }, /sample status/);
    }
  });

  it("limits the unit workflow to the supported real field discriminants", () => {
    for (const constant of ["1", "-1009"]) {
      const { project, target } = setup(constant);
      expect(() => buildAlgebraOperationRequest(project, target, "sage.numberField.elementDossier", "docker",
        { unitStudy: null })).toThrow(/positive field discriminant at most 1000/);
    }
  });

  it("reopens norm equation evidence and rejects forged representatives and steps", () => {
    const { project, k, target } = setup();
    const operation = "sage.numberField.elementDossier";
    const request = buildAlgebraOperationRequest(project, target, operation, "docker", { normEquation: "11" });
    const step = { coefficients: ["3", "1"], denominator: "2" };
    const representatives = [{ coefficients: ["-7", "1"], denominator: "2" }, { coefficients: ["4", "-1"], denominator: "1" }];
    const normEquation = { targetNorm: "11", step, representatives };
    const result = { format: "math3d.sage-number-field-result", schemaVersion: 1, operation, target,
      definitionHash: k.contentHash, normEquation };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      runtime("d03-norm-equation"));
    expect(parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)))
      .algebraEvidence?.[0]).toEqual(evidence);
    const reject = (equation: typeof normEquation, reason: RegExp) => {
      const changed = { ...result, normEquation: equation };
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: changed, resultHash: structuralHash(changed) },
        project.identity.id, project.algebraObjects!)).toThrow(reason);
    };
    reject({ ...normEquation, representatives: [step] }, /exact target norm/);
    // This element has norm 11 and nonintegral trace.
    reject({ ...normEquation, representatives: [{ coefficients: ["-124", "53"], denominator: "11" }] }, /must be integral/);
    reject({ ...normEquation, representatives: [representatives[0], representatives[0]] }, /Duplicate/);
    reject({ ...normEquation, step: { coefficients: ["1", "1"], denominator: "2" } }, /reported norm/);
    reject({ ...normEquation, step: { coefficients: ["3", "-1"], denominator: "2" } }, /exceed one/);

    const emptyRequest = buildAlgebraOperationRequest(project, target, operation, "docker", { normEquation: "3" });
    const empty = { ...result, normEquation: { targetNorm: "3", step, representatives: [] } };
    const noSolutions = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, emptyRequest, empty,
      runtime("d03-norm-equation-empty"));
    expect(parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, noSolutions)))
      .algebraEvidence?.[0]).toEqual(noSolutions);
    for (const normEquation of ["0", "4097", "-4097", "3.5"])
      expect(() => buildAlgebraOperationRequest(project, target, operation, "docker", { normEquation }))
        .toThrow(/nonzero integer target norm/);
  });

  it("reopens principal fractional ideals with cancelling norm valuations and checks each denominator branch", () => {
    const { project, k, target } = setup();
    const operation = "sage.numberField.primeDecomposition";
    const principalElement = { coefficients: ["-63", "24"], denominator: "11" } as const;
    const request = buildAlgebraOperationRequest(project, target, operation, "docker", { principalElement });
    const p3 = { prime: 3, factors: [
      { ideal: "(3)", ramificationIndex: 1, residueDegree: 2, numeratorOrder: 1, denominatorOrder: 0, elementValuation: 1 },
    ] };
    const p11 = { prime: 11, factors: [
      { ideal: "(11,a-4)", ramificationIndex: 1, residueDegree: 1, numeratorOrder: 2, denominatorOrder: 1, elementValuation: 1 },
      { ideal: "(11,a-7)", ramificationIndex: 1, residueDegree: 1, numeratorOrder: 0, denominatorOrder: 1, elementValuation: -1 },
    ] };
    const principalIdeal = { element: principalElement, norm: "9", clearingInteger: "11", primes: [p3, p11] };
    const result = { format: "math3d.sage-number-field-result", schemaVersion: 1, operation, target,
      definitionHash: k.contentHash, principalIdeal };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      runtime("d04-principal"));
    expect(parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)))
      .algebraEvidence?.[0]).toEqual(evidence);
    const reject = (forged: typeof principalIdeal, message: RegExp) => {
      const changed = { ...result, principalIdeal: forged };
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: changed, resultHash: structuralHash(changed) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    reject({ ...principalIdeal, primes: [p3] }, /omits a numerator norm or denominator prime/);
    reject({ ...principalIdeal, primes: [p3, { ...p11, factors: p11.factors.slice(0, 1) }] }, /every branch/);
    reject({ ...principalIdeal, primes: [p3, { ...p11, factors: [
      p11.factors[0], { ...p11.factors[1], denominatorOrder: 0, elementValuation: 0 },
    ] }] }, /denominator contribution/);
    reject({ ...principalIdeal, clearingInteger: "121" }, /least clearing integer/i);
    expect(() => buildAlgebraOperationRequest(project, target, operation, "docker",
      { principalElement: { coefficients: ["0", "0"], denominator: "1" } })).toThrow(/nonzero element/);
  });

  it("checks a unit with a cancelled denominator prime and accepts a factor above 97", () => {
    const { project, k, target } = setup();
    const operation = "sage.numberField.primeDecomposition";
    const base = { format: "math3d.sage-number-field-result", schemaVersion: 1, operation, target, definitionHash: k.contentHash };
    for (const [coefficients, denominator, norm, prime, residueDegree, denominatorOrder, elementValuation] of [
      [["1", "1"], "2", "-1", 2, 2, 1, 0],
      [["-14", "1"], "1", "191", 191, 1, 0, 1],
    ] as const) {
      const principalElement = { coefficients, denominator };
      const request = buildAlgebraOperationRequest(project, target, operation, "docker", { principalElement });
      const principalIdeal = { element: principalElement, norm, clearingInteger: "1", primes: [
        { prime, factors: [
          { ideal: "P1", ramificationIndex: 1, residueDegree,
            numeratorOrder: 1, denominatorOrder, elementValuation },
          ...(prime === 191 ? [{ ideal: "P2", ramificationIndex: 1, residueDegree: 1,
            numeratorOrder: 0, denominatorOrder: 0, elementValuation: 0 }] : []),
        ] },
      ] };
      const result = { ...base, principalIdeal };
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
        runtime(`d04-principal-${prime}`));
      expect(evidence.result).toEqual(result);
      expect(() => createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request,
        { ...result, principalIdeal: { ...principalIdeal, primes: [] } }, runtime(`d04-principal-forged-${prime}`)))
        .toThrow(/omits a numerator norm or denominator prime/);
    }
  });
});
