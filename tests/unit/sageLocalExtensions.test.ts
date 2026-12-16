import { describe, expect, it } from "vitest";
import { addMath3DProjectAlgebraEvidence, algebraOperationsFor, buildAlgebraOperationRequest, compareImaginaryQuadraticPrimeClasses,
  createAlgebraObjectRecord, createMath3DProject, createMixedWorkspaceDocument,
  createProjectAlgebraEvidence, createProjectAlgebraObjectId,
  evaluateSageInertLocalElement, evaluateSageRamifiedLocalElement, evaluateSageSplitLocalElement,
  inspectImaginaryQuadraticPrime, listImaginaryQuadraticIdealClasses, parseMath3DProject,
  inspectImaginaryQuadraticPrimePower,
  parseProjectAlgebraEvidence, parseSageLocalExtensionResult, buildSageLocalExtensionInput,
  serializeMath3DProject, solveImaginaryQuadraticIntegralNorm, structuralHash, summarizeSageLocalExtensionPrimes, type SageLocalExtensionResult,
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
  it.each([["6", "-1", 1n], ["54", "-3", 3n]])(
    "classifies the degree-one branches of the reopened D=-23 field given x² + (%s)",
    (constant, linear, scale) => {
      const { project, target } = setup(constant, linear);
      const reopened = parseMath3DProject(serializeMath3DProject(project));
      const inventory = listImaginaryQuadraticIdealClasses(reopened, target);
      expect(inventory.discriminant).toBe(-23n);
      expect(inventory.originalGenerator).toEqual([0n, scale]);
      expect(inventory.classes.map(({ form }) => form)).toEqual([[1n, 1n, 6n], [2n, -1n, 3n], [2n, 1n, 3n]]);
      expect(inventory.classes[1].branches).toEqual(expect.arrayContaining([
        { prime: 3, residue: 0n }, { prime: 13, residue: 9n },
      ]));
      expect(inventory.classes[2].branches).toEqual(expect.arrayContaining([
        { prime: 3, residue: 1n }, { prime: 13, residue: 5n },
      ]));
    });

  it("keeps all 15 classes for D=-971, including three without a branch in the odd-prime range", () => {
    const { project, target } = setup("243", "-1");
    const inventory = listImaginaryQuadraticIdealClasses(project, target);
    expect(inventory.discriminant).toBe(-971n);
    expect(inventory.classes).toHaveLength(15);
    expect(inventory.classes.filter(({ branches }) => branches.length === 0).map(({ form }) => form))
      .toEqual([[1n, 1n, 243n], [9n, -1n, 27n], [9n, 1n, 27n]]);
  });

  it("uses the nonnegative middle coefficient on tied forms and certifies the field revision", () => {
    const { project, target, k, q } = setup("4", "-1");
    const original = listImaginaryQuadraticIdealClasses(project, target);
    expect(original.classes.map(({ form }) => form)).toEqual([[1n, 1n, 4n], [2n, 1n, 2n]]);
    expect(original.classes[1].branches).toEqual(expect.arrayContaining([
      { prime: 3, residue: 2n }, { prime: 5, residue: 3n },
    ]));
    const revised = upsertMath3DProjectAlgebraObject(project, createAlgebraObjectRecord({
      id: k.id, label: k.label, revision: 2, definition: { kind: "number-field", generator: "a",
        baseField: { objectId: q.id, revision: q.revision }, definingPolynomial: ["6", "-1", "1"] },
    }));
    expect(listImaginaryQuadraticIdealClasses(revised, target)).toEqual(original);
    expect(listImaginaryQuadraticIdealClasses(revised, { ...target, revision: 2 }).discriminant).toBe(-23n);
    for (const invalid of [setup("-5"), setup("251", "-1")])
      expect(() => listImaginaryQuadraticIdealClasses(invalid.project, invalid.target))
        .toThrow(/imaginary quadratic field of absolute discriminant at most 1000/);
  });

  it.each([["6", "-1", 1n], ["54", "-3", 3n]])("solves imaginary quadratic norms in the integral basis for x² + (%s)",
    (constant, linear, scale) => {
      const { project, target } = setup(constant, linear);
      const solve = (norm: string) => solveImaginaryQuadraticIntegralNorm(project, target, norm);
      const result = solve("39");
      expect(result).toMatchObject({ targetNorm: 39n, originalGenerator: [0n, scale] });
      expect(result.solutions).toHaveLength(4);
      expect(result.solutions).toEqual(expect.arrayContaining([[3n, 2n], [-3n, -2n], [5n, -2n], [-5n, 2n]]));
      for (const [x, y] of result.solutions) expect(x * x + x * y + 6n * y * y).toBe(39n);
      for (const norm of ["3", "13", "-39", "-4096"]) expect(solve(norm).solutions).toEqual([]);
      expect(solve("0").solutions).toEqual([[0n, 0n]]);
      for (const norm of ["4097", "-4097", "3.5", "1e2", ""])
        expect(() => solve(norm)).toThrow(/integer target norm/);
    });

  it("counts every Gaussian and Eisenstein unit exactly once and accepts the positive bound", () => {
    const gaussian = setup("1");
    const solveGaussian = (norm: string) => solveImaginaryQuadraticIntegralNorm(gaussian.project, gaussian.target, norm);
    const gaussianUnits = solveGaussian("1").solutions;
    expect(gaussianUnits).toHaveLength(4);
    expect(gaussianUnits).toEqual(expect.arrayContaining([[1n, 0n], [-1n, 0n], [0n, 1n], [0n, -1n]]));
    const boundary = solveGaussian("4096");
    expect(boundary.solutions).toHaveLength(4);
    expect(boundary.solutions).toEqual(expect.arrayContaining([[64n, 0n], [-64n, 0n], [0n, 64n], [0n, -64n]]));
    const eisenstein = setup("1", "-1");
    const eisensteinUnits = solveImaginaryQuadraticIntegralNorm(eisenstein.project, eisenstein.target, "1").solutions;
    expect(eisensteinUnits).toHaveLength(6);
    expect(eisensteinUnits).toEqual(expect.arrayContaining([[1n, 0n], [-1n, 0n], [0n, 1n], [0n, -1n], [1n, -1n], [-1n, 1n]]));
    const real = setup();
    expect(() => solveImaginaryQuadraticIntegralNorm(real.project, real.target, "1")).toThrow(/imaginary quadratic field/);
  });

  it.each([["5", 1n], ["45", 3n]])("inspects prime ideals in the maximal order of x² + %s", (constant, scale) => {
    const { project, target } = setup(constant);
    const inspect = (prime: number) => inspectImaginaryQuadraticPrime(project, target, prime);
    expect(inspect(3)).toEqual({ originalGenerator: [0n, scale], splitting: "split", ideals: [
      { residue: 1n, norm: 3n, generator: null },
      { residue: 2n, norm: 3n, generator: null },
    ] });
    expect(inspect(29).ideals).toEqual([
      { residue: 13n, norm: 29n, generator: [3n, 2n] },
      { residue: 16n, norm: 29n, generator: [-3n, 2n] },
    ]);
    expect(inspect(5)).toMatchObject({ splitting: "ramified", ideals: [
      { residue: 0n, norm: 5n, generator: [0n, 1n] },
    ] });
    expect(inspect(11)).toMatchObject({ splitting: "inert", ideals: [
      { residue: null, norm: 121n, generator: [11n, 0n] },
    ] });
    expect(() => inspect(2)).toThrow(/odd prime/);
    expect(() => inspect(9)).toThrow(/odd prime/);
    expect(() => inspect(37)).toThrow(/odd prime/);
  });

  it("uses the half-integral basis even for a shifted generator", () => {
    const { project, target } = setup("58", "-5");
    const inspect = (prime: number) => inspectImaginaryQuadraticPrime(project, target, prime);
    expect(inspect(3)).toEqual({ originalGenerator: [1n, 3n], splitting: "split", ideals: [
      { residue: 0n, norm: 3n, generator: null },
      { residue: 1n, norm: 3n, generator: null },
    ] });
    expect(inspect(23)).toMatchObject({ splitting: "ramified", ideals: [
      { residue: 12n, norm: 23n, generator: [-1n, 2n] },
    ] });
    const real = setup();
    expect(() => inspectImaginaryQuadraticPrime(real.project, real.target, 3)).toThrow(/imaginary quadratic field/);
  });

  it.each([
    { constant: "54", linear: "-3", classNumber: 3, exponent: 3, norm: 27n,
      witnesses: [[-3n, 2n], [1n, 2n]] },
    { constant: "18", linear: "-1", classNumber: 7, exponent: 7, norm: 2187n,
      witnesses: [[45n, 2n], [47n, -2n]] },
  ])("certifies the least power in both exact split branches for class number $classNumber",
    ({ constant, linear, classNumber, exponent, norm, witnesses }) => {
      const { project, target } = setup(constant, linear);
      for (const [index, residue] of [0n, 1n].entries()) {
        const result = inspectImaginaryQuadraticPrimePower(project, target, 3, residue);
        const [u, v] = witnesses[index];
        expect(result).toMatchObject({ classNumber, exponent, norm });
        expect([[u, v], [-u, -v]]).toContainEqual(result.generator);
      }
    });

  it("uses the order of the ideal class and recognizes principal and ramified ideals", () => {
    const power = (constant: string, prime: number, residue: bigint | null) => {
      const { project, target } = setup(constant);
      return inspectImaginaryQuadraticPrimePower(project, target, prime, residue);
    };
    expect(power("21", 5, 2n)).toMatchObject({ classNumber: 4, exponent: 2, norm: 25n });
    expect(power("14", 3, 1n)).toMatchObject({ classNumber: 4, exponent: 4, norm: 81n });
    expect(power("5", 29, 13n)).toEqual({ classNumber: 2, exponent: 1, norm: 29n, generator: [3n, 2n] });
    expect(power("5", 11, null)).toEqual({ classNumber: 2, exponent: 1, norm: 121n, generator: [11n, 0n] });
    const { project, target } = setup("4", "-1");
    expect(inspectImaginaryQuadraticPrimePower(project, target, 3, 2n))
      .toEqual({ classNumber: 2, exponent: 2, norm: 9n, generator: [3n, 0n] });
    expect(() => power("5", 3, null)).toThrow(/select an exact prime ideal/i);
    expect(() => power("5", 2, 1n)).toThrow(/odd prime/);
    expect(() => power("253", 3, 1n)).toThrow(/discriminant at most 1000/);
    expect(() => power("-5", 3, null)).toThrow(/imaginary quadratic field/);
  });

  it.each([["6", "-1"], ["54", "-3"]])("compares split ideal classes in the field x² + (%s) with linear term %s",
    (constant, linear) => {
      const { project, target } = setup(constant, linear);
      const left = { field: target, prime: 3, residue: 0n };
      const right = { field: target, prime: 13, residue: 9n };
      const sameClass = compareImaginaryQuadraticPrimeClasses(project, left, right);
      expect(sameClass).toMatchObject({ equivalent: true, multiplier: { denominator: 13n }, norm: [3n, 13n] });
      if (!sameClass.equivalent) throw new Error("The reference ideals have the same class.");
      expect([[3n, 2n], [-3n, -2n]]).toContainEqual(sameClass.multiplier.coefficients);
      expect(compareImaginaryQuadraticPrimeClasses(project, left, { ...right, residue: 5n }))
        .toEqual({ equivalent: false });
      const reversed = compareImaginaryQuadraticPrimeClasses(project, right, left);
      expect(reversed).toMatchObject({ equivalent: true, multiplier: { denominator: 3n }, norm: [13n, 3n] });
      if (!reversed.equivalent) throw new Error("The reverse comparison must also give a multiplier.");
      expect([[5n, -2n], [-5n, 2n]]).toContainEqual(reversed.multiplier.coefficients);
    });

  it("compares ramified branches and rejects unsupported comparisons", () => {
    const { project, target, q } = setup("4", "-1");
    const left = { field: target, prime: 3, residue: 2n };
    const right = { field: target, prime: 5, residue: 3n };
    const sameClass = compareImaginaryQuadraticPrimeClasses(project, left, right);
    expect(sameClass).toMatchObject({ equivalent: true, multiplier: { denominator: 5n }, norm: [3n, 5n] });
    if (!sameClass.equivalent) throw new Error("The ramified ideals have the same class.");
    expect([[-1n, 2n], [1n, -2n]]).toContainEqual(sameClass.multiplier.coefficients);
    for (const field of [{ ...target, revision: 2 }, { objectId: q.id, revision: 1 }])
      expect(() => compareImaginaryQuadraticPrimeClasses(project, left, { ...right, field })).toThrow(/same pinned field revision/);
    expect(() => compareImaginaryQuadraticPrimeClasses(project, left, left)).toThrow(/distinct supported odd primes/);
    expect(() => compareImaginaryQuadraticPrimeClasses(project, left, { ...right, prime: 2 })).toThrow(/distinct supported odd primes/);
    for (const candidate of [{ ...right, residue: 8n }, { ...right, residue: 0n }, { ...right, prime: 7, residue: 0n }])
      expect(() => compareImaginaryQuadraticPrimeClasses(project, left, candidate)).toThrow(/degree-one prime branches/);
    for (const unsupported of [setup("253"), setup()]) {
      expect(() => compareImaginaryQuadraticPrimeClasses(unsupported.project, { ...left, field: unsupported.target },
        { ...right, field: unsupported.target })).toThrow(/imaginary quadratic field of absolute discriminant at most 1000/);
    }
  });

  it("summarizes splitting and model availability from the field discriminant", () => {
    const { project, target } = setup();
    const summary = summarizeSageLocalExtensionPrimes(project, target);
    expect(summary.fieldDiscriminant).toBe("5");
    expect(summary.rows.map(({ prime }) => prime)).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31]);
    expect(summary.rows.filter(({ prime }) => [2, 3, 5, 11].includes(prime))).toEqual([
      { prime: 2, splitting: "inert", branchDegrees: [[1, 2]], localModelAvailable: true },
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

  it("offers squarefree models for split, inert, and ramified odd index primes", () => {
    const { project, target } = setup("-45");
    const summary = summarizeSageLocalExtensionPrimes(project, target);
    expect(summary.fieldDiscriminant).toBe("5");
    expect(summary.rows.find(({ prime }) => prime === 3)).toEqual({ prime: 3, splitting: "inert", branchDegrees: [[1, 2]],
      localModelAvailable: true, usesSquarefreeGenerator: true });
    expect(summary.rows.find(({ prime }) => prime === 11)).toMatchObject({ splitting: "split", localModelAvailable: true });
    const splitIndex = setup("-605");
    const ramifiedIndex = setup("-125");
    expect(summarizeSageLocalExtensionPrimes(splitIndex.project, splitIndex.target).rows.find(({ prime }) => prime === 11))
      .toMatchObject({ splitting: "split", localModelAvailable: true, usesSquarefreeGenerator: true });
    expect(summarizeSageLocalExtensionPrimes(ramifiedIndex.project, ramifiedIndex.target).rows.find(({ prime }) => prime === 5))
      .toMatchObject({ splitting: "ramified", branchDegrees: [[2, 1]], localModelAvailable: true,
        usesSquarefreeGenerator: true });
  });

  it.each([
    { constant: "-17", scale: 1, images: ["23", "41"], originalImages: ["23", "105"] },
    { constant: "-153", scale: 3, images: ["5", "59"], originalImages: ["69", "59"] },
  ])("pins split 2-adic integral roots and evaluates elements in x² + ($constant)", ({ constant, scale, images, originalImages }) => {
    const { project, k, target } = setup(constant);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 2, precision: 6 });
    expect(summarizeSageLocalExtensionPrimes(project, target).rows[0]).toEqual({
      prime: 2, splitting: "split", branchDegrees: [[1, 1], [1, 1]], localModelAvailable: true,
    });
    const splitIntegralGenerator = { multiplier: String(2 * scale), offset: String(-scale) };
    const branches = split.branches.map((branch, index) => ({ ...branch, generatorResidue: "1",
      localField: "2-adic Field with capped relative precision 6", uniformizer: "2",
      idealNorm: "2", residueOrder: 2, rootResidue: images[index], rootPrecision: 6,
      integralRootResidue: ["12", "53"][index] }));
    const result = { ...split, target, targetHash: k.contentHash, prime: 2, precision: 6, fieldDiscriminant: "17",
      polynomial: [constant, "0", "1"], splitIntegralGenerator, branches };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "sage-g03-split-dyadic",
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    const savedResult = reopened.algebraEvidence?.[0].result as SageLocalExtensionResult;
    expect(savedResult).toEqual(result);
    expect(evaluateSageSplitLocalElement(savedResult, {
      coefficients: [String(scale), "1"], denominator: String(2 * scale),
    })).toMatchObject([
      { representative: { numerator: "12", denominator: "1" }, absolutePrecision: 6, valuation: { kind: "exact", value: 2 } },
      { representative: { numerator: "53", denominator: "1" }, absolutePrecision: 6, valuation: { kind: "exact", value: 0 } },
    ]);
    expect(evaluateSageSplitLocalElement(savedResult, { coefficients: ["0", "1"], denominator: "1" }))
      .toMatchObject(originalImages.map((numerator) => ({ representative: { numerator, denominator: "1" }, absolutePrecision: 7 })));

    const reject = (forged: typeof result, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    reject({ ...result, splitIntegralGenerator: { ...splitIntegralGenerator, offset: "0" } }, /integral generator relation/);
    reject({ ...result, branches: [{ ...branches[0], integralRootResidue: "13" }, branches[1]] }, /integral root/);
    reject({ ...result, branches: [branches[0], { ...branches[0], ideal: branches[1].ideal }] }, /distinct and ordered/);
  });

  it.each([
    { polynomial: ["-5", "0", "1"], offset: "-1", multiplier: "2", residue: "1" },
    { polynomial: ["-20", "0", "1"], offset: "-2", multiplier: "4", residue: "0" },
    { polynomial: ["-1", "-1", "1"], offset: "0", multiplier: "1", residue: "ω̄" },
  ])("pins the inert 2-adic integral and residue bases for $polynomial", ({ polynomial, offset, multiplier, residue }) => {
    const { project, k, target } = setup(polynomial[0], polynomial[1]);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 2, precision: 6 });
    expect(summarizeSageLocalExtensionPrimes(project, target).rows[0])
      .toMatchObject({ prime: 2, splitting: "inert", branchDegrees: [[1, 2]], localModelAvailable: true });
    const inertIntegralGenerator = { offset, multiplier, polynomial: ["-1", "-1", "1"] };
    const branch = { ...inert.branches[0], idealNorm: "4", residueOrder: 4, generatorResidue: residue,
      localField: "2-adic Unramified Extension Field", uniformizer: "2" };
    const result = { ...inert, target, targetHash: k.contentHash, prime: 2, precision: 6, polynomial,
      inertIntegralGenerator, branches: [branch] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "sage-g03-inert-dyadic",
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    expect(branch).toMatchObject({ ramificationIndex: 1, residueDegree: 2, residueOrder: 4, basePrimeValuation: 1 });
    const reject = (forged: unknown, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    const { inertIntegralGenerator: _omitted, ...withoutRelation } = result;
    reject(withoutRelation, /Inert integral generator relation/);
    reject({ ...result, inertIntegralGenerator: { ...inertIntegralGenerator, multiplier: "3" } }, /Inert integral generator relation/);
    reject({ ...result, inertIntegralGenerator: { ...inertIntegralGenerator, polynomial: ["1", "-1", "1"] } }, /relation or polynomial/);
    reject({ ...result, branches: [{ ...branch, generatorResidue: "1 + ω̄" }] }, /prime-ideal residue/);
    reject({ ...result, branches: [{ ...branch, residueOrder: 2 }] }, /residue degree/);

    const input = buildSageLocalExtensionInput(reopened, target, 2, 6);
    const saved = parseSageLocalExtensionResult(reopened.algebraEvidence?.[0].result, input);
    const evaluate = (u: string, v: string, d: string) =>
      evaluateSageInertLocalElement(saved, input, { coefficients: [u, v], denominator: d });
    const scale = BigInt(multiplier);
    const inBasis = (constant: bigint, coefficient: bigint, denominator: bigint) =>
      evaluate(String(constant * scale - coefficient * BigInt(offset)), String(coefficient), String(denominator * scale));
    expect(inBasis(0n, 1n, 3n)).toEqual({
      originalGenerator: [BigInt(offset), scale],
      constant: { numerator: "0", denominator: "1" }, omegaCoefficient: { numerator: "1", denominator: "3" },
      valuation: 0, residue: [0n, 1n],
      expansion: { numerator: [0n, 43n], denominator: 1n, relativePrecision: 6, absolutePrecision: 6 },
    });
    expect(inBasis(0n, 1n, 2n)).toMatchObject({
      omegaCoefficient: { numerator: "1", denominator: "2" }, valuation: -1, residue: null,
      expansion: { numerator: [0n, 1n], denominator: 2n, relativePrecision: 6, absolutePrecision: 5 },
    });
    expect(inBasis(0n, 1n, 128n)).toMatchObject({ valuation: -7, residue: null,
      expansion: { numerator: [0n, 1n], denominator: 128n, absolutePrecision: -1 } });
    expect(inBasis(1n, 1n, 1n)).toMatchObject({ valuation: 0, residue: [1n, 1n] });
    expect(inBasis(0n, 2n, 1n)).toMatchObject({ valuation: 1, residue: [0n, 0n],
      expansion: { numerator: [0n, 2n], denominator: 1n, absolutePrecision: 7 } });
    expect(inBasis(0n, -1n, 3n)).toMatchObject({ valuation: 0, residue: [0n, 1n],
      expansion: { numerator: [0n, 21n], denominator: 1n } });
    expect(evaluate("0", "0", "1")).toMatchObject({ valuation: "infinity", residue: [0n, 0n], expansion: null });
    expect(() => evaluate("0", "0", "0")).toThrow(/denominator/);
    expect(() => evaluateSageInertLocalElement({
      ...saved, inertIntegralGenerator: { ...inertIntegralGenerator, offset: "2", polynomial: ["-1", "-1", "1"] },
    }, input, { coefficients: ["0", "1"], denominator: "1" })).toThrow(/Inert integral generator relation/);
  });

  it.each([
    { constant: "1", fieldDiscriminant: "-4", multiplier: "1", offset: "1", polynomial: ["2", "2", "1"], residue: "1" },
    { constant: "4", fieldDiscriminant: "-4", multiplier: "2", offset: "2", polynomial: ["2", "2", "1"], residue: "0" },
    { constant: "-2", fieldDiscriminant: "8", multiplier: "1", offset: "0", polynomial: ["-2", "0", "1"], residue: "0" },
  ])("pins the ramified 2-adic uniformizer for x² + ($constant)", ({ constant, fieldDiscriminant,
    multiplier, offset, polynomial, residue }) => {
    const { project, k, target } = setup(constant);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 2, precision: 6 });
    expect(summarizeSageLocalExtensionPrimes(project, target).rows[0])
      .toMatchObject({ prime: 2, splitting: "ramified", localModelAvailable: true });
    const ramifiedIntegralUniformizer = { multiplier, offset, polynomial };
    const branch = { ...ramified.branches[0], idealNorm: "2", residueOrder: 2, generatorResidue: residue,
      localField: "2-adic Eisenstein extension", uniformizer: "pi" };
    const result = { ...ramified, target, targetHash: k.contentHash, prime: 2, precision: 6, fieldDiscriminant,
      polynomial: [constant, "0", "1"], ramifiedIntegralUniformizer, branches: [branch] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: "sage-g03-ramified-dyadic",
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    expect(branch).toMatchObject({ ramificationIndex: 2, residueDegree: 1, uniformizerValuation: 1, basePrimeValuation: 2 });
    const savedResult = reopened.algebraEvidence?.[0].result as SageLocalExtensionResult;
    const input = buildSageLocalExtensionInput(reopened, target, 2, 6);
    const evaluate = (u: string, d: string, v = "1") =>
      evaluateSageRamifiedLocalElement(savedResult, input, { coefficients: [u, v], denominator: d });
    expect(evaluate(String(-Number(offset)), multiplier)).toEqual({
      constant: { numerator: "0", denominator: "1" }, uniformizerCoefficient: { numerator: "1", denominator: "1" },
      valuation: 1, residue: "0",
    });
    expect(evaluate(String(2 * Number(multiplier) - Number(offset)), String(2 * Number(multiplier)))).toEqual({
      constant: { numerator: "1", denominator: "1" }, uniformizerCoefficient: { numerator: "1", denominator: "2" },
      valuation: -1, residue: null,
    });
    expect(evaluate(String(Number(multiplier) - Number(offset)), multiplier)).toMatchObject({ valuation: 0, residue: "1" });
    expect(evaluate("0", "2", "0")).toEqual({
      constant: { numerator: "0", denominator: "1" }, uniformizerCoefficient: { numerator: "0", denominator: "1" },
      valuation: "infinity", residue: "0",
    });
    const reject = (forged: typeof result & { generatorShift?: number }, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    reject({ ...result, ramifiedIntegralUniformizer: { ...ramifiedIntegralUniformizer, multiplier: "3" } }, /generator relation/);
    reject({ ...result, ramifiedIntegralUniformizer: { ...ramifiedIntegralUniformizer, polynomial: ["2", "4", "1"] } }, /uniformizer polynomial/);
    reject({ ...result, branches: [{ ...branch, generatorResidue: residue === "0" ? "1" : "0" }] }, /prime-ideal residue/);
    reject({ ...result, branches: [{ ...branch, basePrimeValuation: 1 }] }, /uniformizer data/);
    reject({ ...result, generatorShift: 1 }, /generator shift/);
    expect(() => evaluateSageRamifiedLocalElement({
      ...savedResult, ramifiedIntegralUniformizer: { ...savedResult.ramifiedIntegralUniformizer!, offset: "9" },
    }, input, { coefficients: ["0", "1"], denominator: "1" })).toThrow(/generator relation/);
  });

  it.each([
    { constant: "-605", prime: 11, precision: 8, radicand: "5", multiplier: "11",
      theta: ["166211214", "48147667"], images: ["113452306", "100906575"] },
    { constant: "-1053", prime: 3, precision: 2, radicand: "13", multiplier: "9",
      theta: ["7", "2"], images: ["0", "0"] },
  ])("pins and reopens both squarefree split branches at p=$prime", ({ constant, prime, precision, radicand, multiplier, theta, images }) => {
    const { project, k, target } = setup(constant);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker", { prime, precision });
    const splitGenerator = { radicand, multiplier, offset: "0", denominator: 1 };
    const branches = split.branches.map((branch, index) => ({ ...branch, ideal: `Prime ${index + 1}`,
      idealNorm: String(prime), residueOrder: prime, generatorResidue: "0", rootResidue: images[index],
      rootPrecision: precision, squarefreeRootResidue: theta[index] }));
    const result = { ...split, target, targetHash: k.contentHash, prime, precision, fieldDiscriminant: radicand,
      polynomial: [constant, "0", "1"], splitGenerator, branches };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: `sage-g03-squarefree-split-${prime}`,
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.find(({ id }) => id === k.id)?.revisions[0]).toEqual(k);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    const reject = (forged: typeof result, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    reject({ ...result, splitGenerator: { ...splitGenerator, multiplier: "1" } }, /Split generator relation/);
    reject({ ...result, branches: [{ ...branches[0], squarefreeRootResidue: "0" }, branches[1]] }, /Split squarefree root/);
    reject({ ...result, branches: [...branches].reverse() }, /distinct and ordered/);
    if (prime === 11) reject({ ...result, branches: [
      { ...branches[0], rootResidue: images[1] }, { ...branches[1], rootResidue: images[0] },
    ] }, /Split squarefree root/);
    else reject({ ...result, branches: [branches[0], { ...branches[1], squarefreeRootResidue: theta[0] }] },
      /distinct and ordered/);
    const savedResult = reopened.algebraEvidence?.[0].result as SageLocalExtensionResult;
    if (prime === 11) {
      expect(evaluateSageSplitLocalElement(savedResult, { coefficients: ["-44", "1"], denominator: "121" }))
        .toMatchObject([
          { representative: { numerator: "15110110", denominator: "1" }, absolutePrecision: 7,
            valuation: { kind: "exact", value: 0 } },
          { representative: { numerator: "48147663", denominator: "11" }, absolutePrecision: 7,
            valuation: { kind: "exact", value: -1 } },
        ]);
    } else {
      expect(evaluateSageSplitLocalElement(savedResult, { coefficients: ["0", "1"], denominator: "9" }))
        .toMatchObject([
          { representative: { numerator: "7", denominator: "1" }, absolutePrecision: 2 },
          { representative: { numerator: "2", denominator: "1" }, absolutePrecision: 2 },
        ]);
      expect(evaluateSageSplitLocalElement(savedResult, { coefficients: ["-144", "1"], denominator: "1" }))
        .toMatchObject([
          { representative: { numerator: "0" }, absolutePrecision: 4, valuation: { kind: "exact", value: 7,
            normProof: { norm: { numerator: "19683", denominator: "1" }, normValuation: 9, conjugateValuation: 2 } } },
          { representative: { numerator: "36" }, absolutePrecision: 4, valuation: { kind: "exact", value: 2 } },
        ]);
    }
  });

  it("evaluates a rational field element in both saved split branches with the achieved cutoff", () => {
    const { project, k, target } = setup();
    const input = buildSageLocalExtensionInput(project, target, 11, 8);
    const model = parseSageLocalExtensionResult({ ...split, target, targetHash: k.contentHash }, input);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["-4", "1"], denominator: "11" }))
      .toEqual([
        { ideal: split.branches[0].ideal, representative: { numerator: "15110110", denominator: "1" },
          absolutePrecision: 7, valuation: { kind: "exact", value: 0 } },
        { ideal: split.branches[1].ideal, representative: { numerator: "48147663", denominator: "11" },
          absolutePrecision: 7, valuation: { kind: "exact", value: -1 } },
      ]);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["-4", "1"], denominator: "22" }))
      .toMatchObject([
        { representative: { numerator: "7555055", denominator: "1" }, absolutePrecision: 7 },
        { representative: { numerator: "131253272", denominator: "11" }, absolutePrecision: 7 },
      ]);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["-22", "0"], denominator: "33" }))
      .toMatchObject(model.branches.map(() => ({ representative: { numerator: "-2", denominator: "3" },
        absolutePrecision: null, valuation: { kind: "exact", value: 0 } })));
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["0", "0"], denominator: "11" }))
      .toMatchObject(model.branches.map(() => ({ absolutePrecision: null, valuation: { kind: "exact", value: "infinity" } })));
    expect(() => evaluateSageSplitLocalElement(model, { coefficients: ["1", "1"], denominator: "0" }))
      .toThrow(/denominator/);
  });

  it("uses the exact norm to prove either split valuation beyond the saved cutoff", () => {
    const { project, k, target } = setup();
    const input = buildSageLocalExtensionInput(project, target, 11, 2);
    const model = parseSageLocalExtensionResult({ ...split, target, targetHash: k.contentHash, precision: 2,
      branches: split.branches.map((branch, index) => ({ ...branch, rootResidue: index === 0 ? "48" : "73", rootPrecision: 2 })),
    }, input);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["-1258", "1"], denominator: "1" }))
      .toMatchObject([
        { representative: { numerator: "0", denominator: "1" }, absolutePrecision: 2,
          valuation: { kind: "exact", value: 3,
            normProof: { norm: { numerator: "1582559", denominator: "1" }, normValuation: 3, conjugateValuation: 0 } } },
        { representative: { numerator: "25", denominator: "1" }, absolutePrecision: 2,
          valuation: { kind: "exact", value: 0 } },
      ]);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["-1258", "1"], denominator: "1331" }))
      .toMatchObject([
        { representative: { numerator: "0" }, absolutePrecision: -1, valuation: { kind: "exact", value: 0,
          normProof: { norm: { numerator: "1189", denominator: "1331" }, normValuation: -3, conjugateValuation: -3 } } },
        { absolutePrecision: -1, valuation: { kind: "exact", value: -3 } },
      ]);
    expect(evaluateSageSplitLocalElement(model, { coefficients: ["1258", "1"], denominator: "1" }))
      .toMatchObject([
        { absolutePrecision: 2, valuation: { kind: "exact", value: 0 } },
        { representative: { numerator: "0" }, absolutePrecision: 2, valuation: { kind: "exact", value: 3 } },
      ]);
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
    { constant: "-45", relation: [-3n, 6n], u: "3", d: 30,
      alternate: { radicand: "5", multiplier: "3", offset: "0", denominator: 1 } },
    { constant: "-5", relation: [-1n, 2n], u: "1", d: 10, alternate: null },
    { constant: "1", relation: [0n, 1n], u: "0", d: 5, alternate: null },
  ] as const)("evaluates elements in a reopened schema-1 inert 3-adic model for constant $constant",
    ({ constant, relation, u, d, alternate }) => {
      const { project, k, target } = setup(constant);
      const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
        { prime: 3, precision: 6 });
      const result = {
        ...inert, target, targetHash: k.contentHash, fieldDiscriminant: constant === "1" ? "-4" : "5",
        polynomial: [constant, "0", "1"], precision: 6,
        ...(alternate ? { inertGenerator: alternate } : {}),
        branches: [{ ...inert.branches[0], generatorResidue: alternate ? "0" : inert.branches[0].generatorResidue }],
      };
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
        { engine: "sagemath", version: "10.10", backend: "docker", jobId: "sage-g03-inert-element",
          elapsedMs: 1, warnings: [] });
      const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
      const persisted = reopened.algebraEvidence?.[0].result;
      expect(persisted).toEqual(result);
      const input = buildSageLocalExtensionInput(reopened, target, 3, 6);
      const saved = parseSageLocalExtensionResult(persisted, input);
      const evaluate = (denominator: number) => evaluateSageInertLocalElement(saved, input,
        { coefficients: [u, "1"], denominator: String(denominator) });
      expect(evaluate(d)).toEqual({ originalGenerator: relation, constant: { numerator: "0", denominator: "1" },
        omegaCoefficient: { numerator: "1", denominator: "5" }, valuation: 0, residue: [0n, 2n],
        expansion: { numerator: [0n, 146n], denominator: 1n, relativePrecision: 6, absolutePrecision: 6 } });
      expect(evaluate(d / 5 * 3)).toMatchObject({ omegaCoefficient: { numerator: "1", denominator: "3" },
        valuation: -1, residue: null,
        expansion: { numerator: [0n, 1n], denominator: 3n, relativePrecision: 6, absolutePrecision: 5 } });
      expect(evaluate(d / 5).residue).toEqual([0n, 1n]);
      if (alternate) expect(() => evaluateSageInertLocalElement({
        ...saved, inertGenerator: { ...alternate, multiplier: "4" },
      }, input, { coefficients: [u, "1"], denominator: String(d) })).toThrow(/Inert generator relation/);
    });

  it.each([
    { polynomial: ["-125", "0", "1"], offset: "0", denominator: 1, residue: "0" },
    { polynomial: ["-31", "-1", "1"], offset: "1", denominator: 2, residue: "3" },
  ] as const)("checks and reopens the ramified squarefree uniformizer for $polynomial", ({ polynomial, offset, denominator, residue }) => {
    const { project, k, target } = setup(polynomial[0], polynomial[1]);
    const request = buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
      { prime: 5, precision: 8 });
    const ramifiedGenerator = { radicand: "5", multiplier: "5", offset, denominator };
    const branch = { ...ramified.branches[0], generatorResidue: residue, uniformizer: "theta" };
    const result = { ...ramified, target, targetHash: k.contentHash, polynomial, ramifiedGenerator, branches: [branch] };
    const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects!, request, result,
      { engine: "sagemath", version: "10.10", backend: "docker", jobId: `sage-g03-ramified-squarefree-${residue}`,
        elapsedMs: 1, warnings: [] });
    const reopened = parseMath3DProject(serializeMath3DProject(addMath3DProjectAlgebraEvidence(project, evidence)));
    expect(reopened.algebraObjects?.find(({ id }) => id === k.id)?.revisions[0]).toEqual(k);
    expect(reopened.algebraEvidence?.[0].result).toEqual(result);
    const reject = (forged: unknown, message: RegExp) => {
      expect(() => parseProjectAlgebraEvidence({ ...evidence, result: forged, resultHash: structuralHash(forged) },
        project.identity.id, project.algebraObjects!)).toThrow(message);
    };
    const { ramifiedGenerator: _omitted, ...withoutRelation } = result;
    const input = buildSageLocalExtensionInput(reopened, target, 5, 8);
    expect(evaluateSageRamifiedLocalElement(reopened.algebraEvidence?.[0].result as SageLocalExtensionResult, input,
      { coefficients: [String(-Number(offset)), String(denominator)], denominator: "25" })).toEqual({
      constant: { numerator: "0", denominator: "1" }, uniformizerCoefficient: { numerator: "1", denominator: "5" },
      valuation: -1, residue: null,
    });
    reject(withoutRelation, /Ramified generator relation/);
    reject({ ...result, ramifiedGenerator: { ...ramifiedGenerator, multiplier: "1" } }, /Ramified generator relation/);
    reject({ ...result, ramifiedGenerator: { ...ramifiedGenerator, denominator: denominator === 1 ? 2 : 1 } },
      /Ramified generator relation/);
    reject({ ...result, branches: [{ ...branch, generatorResidue: "2" }] }, /prime-ideal residue/);
    reject({ ...result, branches: [{ ...branch, uniformizerValuation: 3 }] }, /uniformizer data/);
    reject({ ...result, generatorShift: 3 }, /generator shift/);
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
    const input = buildSageLocalExtensionInput(reopened, target, 5, 8);
    const savedResult = reopened.algebraEvidence?.[0].result as SageLocalExtensionResult;
    const element = { coefficients: [String(-shift), "1"] as const, denominator: "5" };
    expect(evaluateSageRamifiedLocalElement(savedResult, input, element)).toMatchObject({ valuation: -1, residue: null });
    expect(evaluateSageRamifiedLocalElement(savedResult, input,
      { coefficients: ["-35", "0"], denominator: "10" })).toMatchObject({ valuation: 0, residue: "4" });
    const { generatorShift: _omitted, ...withoutShift } = savedResult;
    expect(() => evaluateSageRamifiedLocalElement(withoutShift, input, element)).toThrow(/certify an Eisenstein uniformizer/);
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

  it("verifies the residue of an unshifted ramified generator before evaluating", () => {
    const { project, k, target } = setup();
    const input = buildSageLocalExtensionInput(project, target, 5, 8);
    const source = { ...ramified, target, targetHash: k.contentHash };
    const element = { coefficients: ["0", "1"] as const, denominator: "5" };
    const study = parseSageLocalExtensionResult(source, input);
    expect(evaluateSageRamifiedLocalElement(study, input, element)).toMatchObject({ valuation: -1, residue: null });
    const forged = parseSageLocalExtensionResult({ ...source,
      branches: [{ ...source.branches[0], generatorResidue: "1" }],
    }, input);
    expect(() => evaluateSageRamifiedLocalElement(forged, input, element)).toThrow(/residue disagrees/);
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
    for (const prime of [9, 37])
      expect(() => buildAlgebraOperationRequest(project, target, "sage.numberField.localExtensions", "docker",
        { prime, precision: 8 })).toThrow(/supported prime/);
    const gate = algebraOperationsFor(project, target, [{ backend: "docker", available: true,
      operations: ["number-field.prime-decomposition"] }])
      .find((item) => item.definition.id === "sage.numberField.localExtensions")!;
    expect(gate.readyBackend).toBeNull();
    expect(gate.runtimeReason).toContain("number-field.local-extensions");
  });
});
