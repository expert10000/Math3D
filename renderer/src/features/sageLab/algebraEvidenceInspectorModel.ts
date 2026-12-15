import { ALGEBRA_OPERATION_REGISTRY, analyzeBiquadraticExtensionFromDefinition,
  analyzeQuadraticNumberField, formatSagePadicEntry,
  type Math3DProject, type ProjectAlgebraEvidence, type SageLocalExtensionResult,
  type SageNumberFieldPrimeResult, type SagePadicResult, type SagePrimeElement, type SagePrincipalIdealResult,
  type SageNormEquationResult, type SageQuadraticUnitResult } from "@math3d/core";
import { qualifyAlgebraEvidence, type AlgebraEvidenceQualification } from "./algebraEvidenceQualification";
import { formatIntegralElement, formatSquarefreeGeneratorImage } from "./numberTheoryStudy";

export type InspectorFact = Readonly<{ label: string; value: string | readonly string[] | readonly (readonly string[])[] }>;
export type InspectorCheck = Readonly<{ label: string; status: "checked" | "reported" | "unavailable" | "failed";
  detail: string }>;
export type AlgebraEvidenceInspectorModel = Readonly<{
  qualification: AlgebraEvidenceQualification;
  title: string; result: readonly InspectorFact[]; structure: readonly InspectorFact[];
  checks: readonly InspectorCheck[]; mode: "CHECKED" | "COMPUTED" | "FAILED";
  execution: readonly InspectorFact[];
}>;

const text = (value: unknown): string => value === null || value === undefined ? "None" : String(value);
const list = (value: unknown): readonly string[] => Array.isArray(value) ? value.map(text) : [];
const matrix = (value: unknown): readonly (readonly string[])[] => Array.isArray(value)
  ? value.map((row) => list(row)) : [];
const fact = (label: string, value: InspectorFact["value"]): InspectorFact => ({ label, value });
const check = (label: string, status: InspectorCheck["status"], detail: string): InspectorCheck =>
  ({ label, status, detail });
const formatRef = (ref: { objectId: string; revision: number }) => `${ref.objectId}@${ref.revision}`;
const formatPrimeElement = (element: SagePrimeElement, generator: string): string => {
  const [u, v] = element.coefficients;
  const term = v.startsWith("-") ? `− ${v.slice(1)}·${generator}` : `+ ${v}·${generator}`;
  return `(${u} ${term})/${element.denominator}`;
};
const gcd = (left: bigint, right: bigint): bigint => {
  let a = left < 0n ? -left : left, b = right < 0n ? -right : right;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
};

/** Presentation plus operation-specific checks; no unreported Sage algorithm or proof claim is inferred. */
export const algebraEvidenceInspectorModel = (project: Math3DProject,
  evidence: ProjectAlgebraEvidence): AlgebraEvidenceInspectorModel => {
  const operation = evidence.request.operation;
  const title = operation === "sage.numberField.elementDossier" && Object.hasOwn(evidence.request.params, "normEquation")
    ? "Norm equation" : operation === "sage.numberField.elementDossier" && Object.hasOwn(evidence.request.params, "unitStudy")
      ? "Real quadratic units" : ALGEBRA_OPERATION_REGISTRY.find((item) => item.id === operation)?.label ?? operation;
  const qualification = qualifyAlgebraEvidence(project, evidence);
  if (!qualification.canUseResult) return {
    qualification, title, result: [], mode: "FAILED", checks: [check("Saved evidence integrity", "failed",
      qualification.reason)],
    structure: [fact("Status", "Invalid evidence"), fact("Object ID", qualification.objectId),
      fact("Pinned revision", String(qualification.revision)),
      fact("Definition hash", qualification.definitionHash)],
    execution: [fact("Operation", operation), fact("Result ID", qualification.resultId),
      fact("Result hash", evidence.resultHash)],
  };
  const entry = project.algebraObjects?.find((item) => item.id === evidence.request.target.objectId);
  const source = entry?.revisions[evidence.request.target.revision - 1];
  const sourceStatus = qualification.status === "historical" ? "Historical revision" :
    qualification.status === "stale" ? "Stale parent definition" :
      qualification.status === "archived" ? "Archived" : "Current";
  const structure: InspectorFact[] = [
    fact("Structure", source?.label ?? "Missing"), fact("Kind", source?.kind ?? "Missing"),
    fact("Status", sourceStatus), fact("Object ID", evidence.request.target.objectId),
    fact("Pinned revision", evidence.request.target.revision.toString()),
    fact("Definition hash", evidence.targetHash),
    fact("Parent revisions", source?.dependencies.length ? source.dependencies.map(formatRef) : "None"),
  ];
  if (source?.definition.kind === "integer-ring" || source?.definition.kind === "rational-field") {
    structure.push(fact("Presentation", source.definition.kind === "integer-ring" ? "ZZ" : "QQ"),
      fact("Characteristic", "0"));
  } else if (source?.definition.kind === "modular-ring") {
    structure.push(fact("Presentation", `Z/${source.definition.modulus}Z`),
      fact("Modulus", source.definition.modulus));
  } else if (source?.definition.kind === "finite-field") {
    structure.push(fact("Characteristic", String(source.definition.characteristic)),
      fact("Extension degree", String(source.definition.degree)),
      fact("Generator", source.definition.generator));
  } else if (source?.definition.kind === "polynomial-ring") {
    structure.push(fact("Coefficient domain", formatRef(source.definition.coefficientDomain)),
      fact("Variables", source.definition.variables),
      fact("Monomial order", source.definition.monomialOrder));
  } else if (source?.definition.kind === "number-field") {
    const field = analyzeQuadraticNumberField(source.definition.definingPolynomial, source.definition.generator);
    structure.push(fact("Base field", formatRef(source.definition.baseField)),
      fact("Defining polynomial", field.definingPolynomial), fact("Generator", field.generator),
      fact("Signature", `(${field.signature.join(", ")})`),
      fact("Field discriminant", field.fieldDiscriminant),
      fact("Power basis", field.powerBasis), fact("Integral basis", field.integralBasis),
      fact("Embeddings", field.embeddingImages));
  } else if (source?.definition.kind === "field-extension") {
    const extension = source.definition;
    const base = project.algebraObjects?.find((item) => item.id === extension.baseField.objectId)
      ?.revisions[extension.baseField.revision - 1];
    if (base?.definition.kind === "number-field") {
      const tower = analyzeBiquadraticExtensionFromDefinition(base.definition.definingPolynomial,
        base.definition.generator, extension.radicand, extension.generator);
      structure.push(fact("Base field", formatRef(extension.baseField)),
        fact("Relative polynomial", tower.relativePolynomial),
        fact("Absolute basis", tower.absoluteBasis),
        fact("Base generator image coordinates", tower.baseGeneratorImage),
        fact("Degree product", "2 × 2 = 4"));
    }
  } else if (source?.definition.kind === "elliptic-curve") {
    structure.push(fact("Base field", formatRef(source.definition.baseField)),
      fact("Model", "Short Weierstrass"), fact("Coefficient a", source.definition.a),
      fact("Coefficient b", source.definition.b));
  } else if (source?.definition.kind === "ideal") {
    structure.push(fact("Ambient ring", formatRef(source.definition.ambientRing)),
      fact("Generators", source.definition.generators));
  } else if (source?.definition.kind === "quotient-ring") {
    structure.push(fact("Ambient ring", formatRef(source.definition.ambientRing)),
      fact("Ideal", formatRef(source.definition.ideal)));
  } else if (source?.definition.kind === "finite-group") {
    const group = source.definition;
    structure.push(fact("Representation", group.representation),
      fact("Generators", group.representation === "permutation"
        ? group.generators.map((item) => `${item.name}: (${item.images.join(", ")})`)
        : group.generators.map((name, index) => `${name}: C${group.invariantFactors[index]}`)));
  } else if (source?.definition.kind === "module") {
    structure.push(fact("Base ring", formatRef(source.definition.baseRing)),
      fact("Ambient generators", source.definition.generators),
      fact("Relation matrix", source.definition.relationMap.matrix));
  } else if (source?.definition.kind === "chain-complex") {
    structure.push(fact("Coefficient ring", formatRef(source.definition.coefficientRing)),
      fact("Chain modules C0, C1, C2", source.definition.modules.map(formatRef)),
      fact("Boundary maps d1, d2", source.definition.boundaries.map(formatRef)));
  }
  const result = evidence.result as unknown as Record<string, unknown>;
  const params = evidence.request.params;
  const facts: InspectorFact[] = [];
  const checks: InspectorCheck[] = [];
  let mode: AlgebraEvidenceInspectorModel["mode"] = "COMPUTED";
  checks.push(check("Saved evidence integrity", "checked",
    "Output schema, result hash and pinned definition match the Project."));
  switch (operation) {
    case "sage.ellipticCurve.dossier": {
      facts.push(fact("Discriminant", text(result.discriminant)),
        fact("j-invariant", text(result.jInvariant)),
        fact("Characteristic", text(result.characteristic)),
        fact("Sample point", result.point ? list(result.point) : "None"),
        fact("Doubled point", result.point ? result.doublePoint ? list(result.doublePoint) : "Point at infinity" : "None"));
      checks.push(check("Elliptic curve arithmetic", "checked",
        "The pinned short Weierstrass discriminant is nonzero; exact j and any point doubling are independently checked."));
      mode = "CHECKED";
      break;
    }
    case "sage.numberField.localExtensions": {
      const branches = result.branches as Record<string, unknown>[];
      facts.push(fact("Prime", text(result.prime)), fact("Base precision digits", text(result.precision)),
        fact("Global field discriminant", text(result.fieldDiscriminant)),
        fact("Prime behavior", text(result.splitting)),
        fact("Local branches", branches.map((branch, index) =>
          `P${index + 1}: e=${text(branch.ramificationIndex)}, f=${text(branch.residueDegree)}, ` +
          `degree=${text(branch.localDegree)}, residue order=${text(branch.residueOrder)}`)),
        fact("Prime ideals", branches.map((branch) => text(branch.ideal))),
        fact("Uniformizers", branches.map((branch) => text(branch.uniformizer))));
      if (typeof result.generatorShift === "number")
        facts.push(fact("Ramified uniformizer", `Original generator − ${result.generatorShift}`));
      const local = evidence.result as SageLocalExtensionResult;
      const squarefree = local.splitGenerator ?? local.inertGenerator ?? local.ramifiedGenerator;
      if (squarefree) facts.push(fact("Squarefree local relation",
        `θ² = ${squarefree.radicand}. Original generator = ${formatSquarefreeGeneratorImage(squarefree)}.`));
      if (local.ramifiedGenerator)
        facts.push(fact("Ramified uniformizer", "Squarefree generator θ"));
      if (local.ramifiedIntegralUniformizer) {
        const { offset, multiplier, polynomial } = local.ramifiedIntegralUniformizer;
        facts.push(fact("Ramified uniformizer",
          `π with Eisenstein polynomial coefficients [${polynomial.join(", ")}], constant term first.`),
        fact("Original generator", formatIntegralElement([BigInt(offset), BigInt(multiplier)], "π")));
      }
      if (local.splitGenerator) facts.push(fact("Squarefree roots",
        local.branches.map((branch, index) => `P${index + 1}: ${branch.squarefreeRootResidue} modulo ${local.prime}^${local.precision}`)));
      const integral = local.splitIntegralGenerator ?? local.inertIntegralGenerator;
      if (integral) {
        const { offset, multiplier } = integral;
        facts.push(fact("Integral local relation",
          `ω = (1 + √D)/2. Original generator = ${formatIntegralElement([BigInt(offset), BigInt(multiplier)])}.`));
      }
      if (local.splitIntegralGenerator) {
        facts.push(fact("Integral roots", local.branches.map((branch, index) =>
          `P${index + 1}: ${branch.integralRootResidue} modulo 2^${local.precision}`)));
      }
      if (local.inertIntegralGenerator) {
        facts.push(fact("Integral generator polynomial", `[${local.inertIntegralGenerator.polynomial.join(", ")}], constant term first`),
          fact("Residue field basis", "𝔽₄ with basis (1, ω̄) and ω̄² + ω̄ + 1 = 0"),
          fact("Original generator residue", local.branches[0].generatorResidue));
      }
      checks.push(check("Quadratic local data", "checked",
        "The pinned field discriminant determines split, inert or ramified behavior. Checks cover e·f, ideal norms, residue orders, base-prime valuations, split roots and any change of generator."));
      mode = "CHECKED";
      break;
    }
    case "sage.numberTheory.padic": {
      const padic = evidence.result as SagePadicResult;
      const entries = padic.entries;
      facts.push(fact("Domain", `${text(result.domain)}(${text(result.prime)})`),
        fact("Requested precision digits", text(result.precision)));
      for (const key of ["a", "b", "sum", "product"] as const) {
        const entry = entries[key];
        facts.push(fact(`${key} display`, formatSagePadicEntry(entry, padic.prime)),
          fact(`${key} valuation`, text(entry.valuation)),
          fact(`${key} absolute precision`, entry.absolutePrecision === null ? "∞" : text(entry.absolutePrecision)),
          fact(`${key} relative precision`, text(entry.relativePrecision)),
          fact(`${key} zero status`, text(entry.zeroStatus)),
          fact(`${key} unit digits`, list(entry.digits)));
      }
      const root = padic.hensel;
      if (root && "kind" in root) {
        facts.push(fact("Hensel candidate count", text(root.rootResidues.length)),
          fact("Hensel modulus", text(root.modulus)),
          fact("Hensel checked precision", text(root.checkedPrecision)));
      } else if (root) {
        facts.push(fact("Hensel root residue", text(root.rootResidue)),
          fact("Hensel modulus", text(root.modulus)),
          fact("Hensel absolute precision", text(root.absolutePrecision)));
      }
      checks.push(check("p-adic precision and congruence", "checked",
        "Exact rational sources, unit digits, valuations, precision propagation, finite-precision zero labels and any Hensel root congruence are independently checked. Displays are derived from checked coefficients."));
      mode = "CHECKED";
      break;
    }
    case "sage.finiteField.explore": {
      const selected = result.selected as Record<string, unknown>;
      facts.push(fact("Field", `GF(${text(result.characteristic)}^${text(result.degree)})`),
        fact("Order", text(result.order)), fact("Generator", text(result.generator)),
        fact("Defining polynomial coefficients", result.definingPolynomial === null ? "Prime field" : list(result.definingPolynomial)),
        fact("Selected element coefficients", list(selected.coefficients)),
        fact("Frobenius orbit", matrix(selected.frobeniusOrbit)),
        fact("Trace", text(selected.trace)), fact("Norm", text(selected.norm)),
        fact("Minimal polynomial coefficients", list(selected.minimalPolynomial)),
        fact("Multiplicative order", text(selected.multiplicativeOrder)),
        fact("Primitive", selected.primitive ? "Yes" : "No"),
        fact("Enumerated elements", String((result.elements as unknown[]).length)));
      checks.push(check("Exact finite-field arithmetic", "checked",
        "The saved modulus, element enumeration, Frobenius orbit, trace, norm, primitive list and bounded multiplication table were independently checked."));
      mode = "CHECKED";
      break;
    }
    case "sage.chain.homology": {
      const groups = result.groups as { degree: number; freeRank: number; torsionOrders: string[] }[];
      const notation = (group: typeof groups[number]) => {
        const parts = [...Array.from({ length: group.freeRank }, () => "ZZ"),
          ...group.torsionOrders.map((order) => `ZZ/${order}ZZ`)];
        return parts.length ? parts.join(" ⊕ ") : "0";
      };
      facts.push(...groups.map((group) => fact(`H${group.degree}`, notation(group))),
        fact("Chain ranks C0, C1, C2", list(result.dimensions)),
        fact("Boundary ranks d1, d2", [
          String((result.boundary1Smith as { diagonal: string[] }).diagonal.filter((entry) => entry !== "0").length),
          String((result.restrictedBoundary2Smith as { diagonal: string[] } | null)?.diagonal.filter((entry) => entry !== "0").length ?? 0)]),
        fact("Boundary d1 Smith diagonal", (result.boundary1Smith as { diagonal: string[] }).diagonal),
        fact("Restricted d2 Smith diagonal", (result.restrictedBoundary2Smith as { diagonal: string[] } | null)?.diagonal ?? "Zero kernel rank"));
      checks.push(check("Exact chain condition", "checked", "Pinned integer boundary matrices satisfy d1·d2=0."),
        check("Homology witnesses", "checked", "Unimodular Smith matrices, kernel-basis inverse, restricted image, free ranks and torsion factors verify exactly."));
      mode = "CHECKED";
      break;
    }
    case "sage.module.invariantFactors": {
      const torsion = result.torsionOrders as string[];
      const smith = result.smith as { form: string[][]; diagonal: string[] } | null;
      const freeRank = result.freeRank as number;
      const summands = [...Array.from({ length: freeRank }, () => "ZZ"),
        ...torsion.map((order) => `ZZ/${order}ZZ`)];
      facts.push(fact("Decomposition", summands.length ? summands.join(" ⊕ ") : "0"),
        fact("Free rank", String(freeRank)),
        fact("Torsion invariant factors", torsion.length ? torsion : "None"),
        fact("Smith diagonal", smith?.diagonal ?? "No relations"),
        fact("Smith form", smith?.form ?? []));
      checks.push(check("Module classification", "checked", smith
        ? "Exact unimodular U and V verify U·A·V=D; diagonal divisibility and the free and torsion summands match."
        : "The pinned relation map has zero columns, so the module is free."));
      mode = "CHECKED";
      break;
    }
    case "sage.group.dossier": {
      const subgroups = result.subgroups as { members: number[]; normal: boolean }[];
      facts.push(fact("Group order", text(result.order)), fact("Action degree", text(result.actionDegree)),
        fact("Center order", String((result.center as number[]).length)),
        fact("Center element indices", list(result.center)),
        fact("Conjugacy classes", (result.conjugacyClasses as number[][]).map((items) => items.join(", "))),
        fact("Subgroups", subgroups.map((item) => `{${item.members.join(", ")}}${item.normal ? " · normal" : ""}`)),
        fact("GAP version", text(result.gapVersion)), fact("Enumeration", "Complete"));
      checks.push(check("Finite group invariants", "checked",
        "The app independently rebuilds the exact action, center, conjugacy partition and complete bounded subgroup list."));
      mode = "CHECKED";
      break;
    }
    case "sage.group.actionCharacters": {
      const matrices = result.generatorMatrices as number[][][];
      facts.push(fact("Group order", text(result.order)), fact("Action degree", text(result.actionDegree)),
        fact("Selected point", text(result.point)), fact("Orbit", list(result.orbit)),
        fact("Stabilizer element indices", list(result.stabilizer)),
        fact("Generator permutation matrices", matrices.map((rows, index) =>
          `M${index + 1} = [${rows.map((row) => row.join(", ")).join("; ")}]`)),
        fact("Permutation character by element index", list(result.permutationCharacter)),
        fact("Conjugacy classes", (result.conjugacyClasses as number[][]).map((items) => items.join(", "))),
        fact("GAP version", text(result.gapVersion)));
      checks.push(check("Orbit, stabilizer and matrices", "checked",
        "The app reconstructs the natural permutation action and verifies orbit size × stabilizer size = group order."),
        check("Permutation character", "checked",
          "Each character value equals the exact number of points fixed by its group element."));
      if (result.characterStatus === "integer-table") {
        facts.push(fact("Irreducible character rows", matrix(result.irreducibleCharacters)),
          fact("Permutation representation multiplicities", list(result.multiplicities)));
        checks.push(check("Integer character table", "reported",
          "GAP supplied the irreducible rows; the app checks row orthogonality, degree squares and decomposition multiplicities."));
      } else {
        facts.push(fact("Irreducible character table", "Unavailable in this bounded integer-valued view"));
        checks.push(check("Nonintegral characters", "unavailable",
          "This group has nonintegral character values. The exact action and permutation character remain available."));
      }
      break;
    }
    case "sage.algebra.reconstruct":
      facts.push(fact("Presentation", text(result.text)), fact("Characteristic", text(result.characteristic)),
        fact("Field", result.isField ? "Yes" : "No"), fact("Base ring", text(result.baseRing)),
        fact("Variables", list(result.variables)));
      if (result.numberField && typeof result.numberField === "object") {
        const field = result.numberField as Record<string, unknown>;
        facts.push(fact("Degree", text(field.degree)), fact("Signature", list(field.signature)),
          fact("Polynomial discriminant", text(field.polynomialDiscriminant)),
          fact("Field discriminant", text(field.fieldDiscriminant)),
          fact("Power basis", list(field.powerBasis)), fact("Sage integral basis", list(field.integralBasis)),
          fact("Embedding count", text(field.embeddingCount)));
      }
      if (result.fieldExtension && typeof result.fieldExtension === "object") {
        const tower = result.fieldExtension as Record<string, unknown>;
        facts.push(fact("Base degree", text(tower.baseDegree)),
          fact("Relative degree", text(tower.relativeDegree)),
          fact("Absolute degree", text(tower.absoluteDegree)),
          fact("Base generator image", text(tower.baseGeneratorImage)),
          fact("Extension generator", text(tower.extensionGenerator)));
        checks.push(check("Field inclusion", "checked",
          "Sage reports a canonical base map, both defining relations vanish, and 2 × 2 = 4."));
        mode = "CHECKED";
      }
      checks.push(check("Definition identity", "checked", "Sage metadata matches the pinned object kind, hash and characteristic."));
      break;
    case "sage.algebra.inspectDomains": {
      const left = result.left as Record<string, unknown>, right = result.right as Record<string, unknown>;
      const forward = result.leftToRight as Record<string, unknown>, reverse = result.rightToLeft as Record<string, unknown>;
      facts.push(fact("Left domain", text(left.text)), fact("Right domain", text(right.text)),
        fact("Left → right", text(forward.status)), fact("Right → left", text(reverse.status)),
        fact("Left → right map", text(forward.mapId)),
        fact("Right → left map", text(reverse.mapId)));
      if (forward.error) facts.push(fact("Left → right error", text((forward.error as Record<string, unknown>).message)));
      if (reverse.error) facts.push(fact("Right → left error", text((reverse.error as Record<string, unknown>).message)));
      checks.push(check("Coercion maps", "reported", "Sage reports directional canonical maps or explicit compatibility errors; the schema checks pinned domain references."));
      break;
    }
    case "sage.numberTheory.gcd": {
      facts.push(fact("Inputs", list(params.values)), fact("Greatest common divisor", text(result.value)));
      const values = list(params.values);
      const canonical = values.length >= 2 && values.length <= 32 &&
        values.every((item) => /^(?:0|-?[1-9][0-9]{0,127})$/.test(item));
      const computed = canonical ? values.reduce((acc, item) => gcd(acc, BigInt(item)), 0n).toString() : null;
      const valid = computed !== null && computed === result.value;
      checks.push(check("Exact GCD", valid ? "checked" : "failed", valid
        ? "Recomputed from the saved integer inputs with exact arithmetic."
        : computed === null ? "Saved GCD inputs are invalid." : `Recomputed ${computed}; saved result is ${text(result.value)}.`));
      mode = valid ? "CHECKED" : "FAILED";
      break;
    }
    case "sage.numberTheory.modInverse": {
      facts.push(fact("Input", text(params.a)), fact("Modulus", text(params.modulus)),
        fact("Inverse", text(result.value)));
      const validInput = /^(?:0|-?[1-9][0-9]{0,127})$/.test(text(params.a)) &&
        /^(?:[2-9]|[1-9][0-9]{1,127})$/.test(text(params.modulus)) &&
        source?.definition.kind === "modular-ring" && source.definition.modulus === params.modulus;
      const modulus = validInput ? BigInt(text(params.modulus)) : 1n;
      const value = validInput ? BigInt(text(result.value)) : 0n;
      const valid = validInput && ((BigInt(text(params.a)) * value) % modulus + modulus) % modulus === 1n;
      checks.push(check("Inverse identity", valid ? "checked" : "failed", valid
        ? "The saved value satisfies a · inverse ≡ 1 (mod n)."
        : validInput ? "The saved value does not satisfy the modular inverse identity."
          : "Saved inverse inputs do not match the pinned modular ring."));
      mode = valid ? "CHECKED" : "FAILED";
      break;
    }
    case "sage.numberField.elementDossier": {
      const generator = source?.definition.kind === "number-field" ? source.definition.generator : "a";
      const display = (element: SagePrimeElement) => formatPrimeElement(element, generator);
      const equation = (evidence.result as SageNormEquationResult).normEquation;
      if (equation) {
        const { targetNorm, step, representatives } = equation;
        facts.push(fact("Target norm", targetNorm), fact("Norm-one step η", display(step)),
          fact("Solution families", representatives.length ? representatives.map(display) : "No integral solutions"));
        if (representatives.length)
          facts.push(fact("Elements in each family", "±r·η^n for a representative r and any integer n"));
        checks.push(check("Norm equation identities", "checked",
          "Each displayed representative is integral with the exact target norm. η is an integral unit of norm one."),
        check("Solution family completeness", "reported", "Sage supplies the representatives modulo units of norm one."));
        mode = "CHECKED";
        break;
      }
      const units = (evidence.result as SageQuadraticUnitResult).units;
      if (units) {
        facts.push(fact("Fundamental unit ε", display(units.fundamentalUnit)), fact("Fundamental unit norm", String(units.norm)));
        if (units.sample) {
          const sample = units.sample;
          facts.push(fact("Field element", display(sample.element)), fact("Element norm to QQ", sample.norm),
            fact("Unit status", sample.status === "unit" ? "Unit" : sample.status === "nonintegral" ? "Nonintegral" : "Integral nonunit"));
          if (sample.status === "unit")
            facts.push(fact("Unit decomposition", `x = ${sample.sign === -1 ? "−" : ""}ε^${sample.exponent}`));
        }
        checks.push(check("Quadratic unit identities", "checked",
          "The generator is an integral unit greater than one at the larger real root. Any sample status and decomposition are checked in the pinned power basis."),
        check("Fundamental generator", "reported", "Sage supplies the fundamental generator of the real quadratic unit group."));
        mode = "CHECKED";
        break;
      }
      const embeddings = Array.isArray(result.embeddings) ? result.embeddings as Record<string, unknown>[] : [];
      facts.push(fact("Element coefficients", list(result.element)), fact("Norm to QQ", text(result.norm)),
        fact("Trace to QQ", text(result.trace)), fact("Power basis", list(result.basis)),
        fact("Base, relative, absolute degrees", [text(result.baseDegree), text(result.relativeDegree), text(result.absoluteDegree)]),
        fact("Embeddings", embeddings.map((item) => `${text(item.generatorImage)} → ${text(item.elementImage)}`)));
      checks.push(check("Quadratic identities", "checked",
        "Exact norm, trace, basis, embeddings and degree product match the pinned defining polynomial."));
      mode = "CHECKED";
      break;
    }
    case "sage.numberField.primeDecomposition": {
      const generator = source?.definition.kind === "number-field" ? source.definition.generator : "a";
      const principal = (evidence.result as SagePrincipalIdealResult).principalIdeal;
      if (principal) {
        const factors = principal.primes.flatMap(({ prime, factors }) => factors
          .filter((factor) => factor.elementValuation !== 0)
          .map(({ ideal, elementValuation }) =>
            `p=${prime} · ${ideal} · exponent ${elementValuation}${elementValuation < 0 ? " · nonintegral" : ""}`));
        facts.push(fact("Field element", formatPrimeElement(principal.element, generator)),
          fact("Element norm to QQ", principal.norm),
          fact("Integrality", principal.clearingInteger !== "1" ? "Nonintegral" : factors.length ? "Integral nonunit" : "Unit"),
          fact("Least clearing integer", principal.clearingInteger),
          fact("Principal fractional ideal", factors.length ? factors : "Unit ideal"));
        checks.push(check("Principal fractional ideal contributions", "checked",
          "The numerator norm, all denominator branches, and the least clearing integer match the pinned element."));
        if (principal.primes.some(({ factors }) => factors.length === 2))
          checks.push(check("Individual prime ideals", "reported", "Sage supplies the individual split-ideal assignments."));
        mode = "CHECKED";
        break;
      }
      const { prime, splitting, factors, degreeCheck, elementAtPrime } = evidence.result as SageNumberFieldPrimeResult;
      facts.push(fact("Rational prime", String(prime)), fact("Splitting", splitting));
      if (elementAtPrime) {
        facts.push(fact("Field element", formatPrimeElement(elementAtPrime, generator)),
          fact("Element norm to QQ", elementAtPrime.norm));
      }
      facts.push(fact("Prime ideal factors", factors.map((item) => {
        const ideal = `${item.ideal} · e=${item.ramificationIndex}, f=${item.residueDegree}, N=${item.norm}`;
        const order = item.elementValuation;
        if (order === undefined) return ideal;
        const status = order === "infinity" ? "zero (integral)" :
          order < 0 ? "nonintegral" : order === 0 ? "unit" : "integral nonunit";
        return `${ideal} · valuation ${order === "infinity" ? "∞" : order} · ${status}`;
      })), fact("Degree check", String(degreeCheck)));
      checks.push(check("Prime decomposition invariants", "checked",
        "Ramification indices, residue degrees and norms satisfy the quadratic degree and discriminant test."));
      if (elementAtPrime) {
        const normOrder = elementAtPrime.normValuation;
        facts.push(fact("Norm valuation check", normOrder === "infinity" ? `v_${prime}(N(x)) = ∞` :
          `${factors.map((item) => `${item.residueDegree}·(${item.elementValuation})`).join(" + ")} = v_${prime}(N(x)) = ${normOrder}`));
        checks.push(check("Element norm and weighted valuation", "checked", normOrder === "infinity"
          ? "The exact zero element has infinite valuation at every prime ideal."
          : "The exact field norm agrees with the sum of ideal valuations weighted by residue degree."));
        if (splitting === "split" && normOrder !== "infinity")
          checks.push(check("Individual prime valuations", "reported", "Sage computes each ideal valuation. The norm identity verifies the weighted total."));
      }
      mode = "CHECKED";
      break;
    }
    case "sage.polynomial.factor":
      facts.push(fact("Polynomial", text(params.polynomial)), fact("Factorization", text(result.text)));
      checks.push(check("Factor identity", "reported", "Factor text was returned by Sage; multiplication back to the input is not recorded."));
      break;
    case "sage.polynomial.roots_exact": {
      const roots = (result.roots as { value: string; multiplicity: number }[]);
      facts.push(fact("Polynomial", text(params.polynomial)), fact("Exact roots", roots.length
        ? roots.map((item) => `${item.value} (multiplicity ${item.multiplicity})`) : "None"));
      checks.push(check("Root substitution", "reported", "Exact roots were returned by Sage; substitution certificates are not recorded."));
      break;
    }
    case "sage.polynomial.dossier": {
      const factors = result.factorization as { unit: string; factors: { polynomial: string; multiplicity: number }[] };
      const roots = result.rationalRoots as { value: string; multiplicity: number }[];
      facts.push(fact("Polynomial", text(result.polynomial)), fact("Degree", text(result.degree)),
        fact("Derivative", text(result.derivative)), fact("Derivative GCD", text(result.derivativeGcd)),
        fact("Square-free", result.squareFree ? "Yes" : "No"),
        fact("Factors", [factors.unit, ...factors.factors.map((item) => `${item.polynomial} × ${item.multiplicity}`)]),
        fact("Rational roots", roots.length ? roots.map((item) => `${item.value} × ${item.multiplicity}`) : "None"),
        fact("Discriminant", text(result.discriminant)));
      checks.push(check("Dossier identities", "reported", "The typed dossier matches its source and QQ[x] domain; factor and derivative identities are not independently recorded."));
      break;
    }
    case "sage.galois.analyze": {
      const group = result.group as Record<string, unknown>;
      const splitting = result.splittingField as Record<string, unknown>;
      const subgroups = result.subgroups as Record<string, unknown>[];
      facts.push(fact("Source polynomial", text(result.sourcePolynomial)),
        fact("Transitive group", text(group.transitiveId)),
        fact("Group classification", text(group.classification)),
        fact("Notation convention", text(group.convention)),
        fact("Group order", text(group.order)),
        fact("Splitting field degree", text(splitting.degree)),
        fact("Splitting field polynomial", text(splitting.definingPolynomial)),
        fact("Regular permutation degree", text(group.regularDegree)),
        fact("Generator indices", list(group.generators)),
        fact("Solvable", group.solvable ? "Yes" : "No"),
        fact("Subgroups", String(subgroups.length)), fact("Lattice", result.complete ? "Complete" : "Truncated"));
      checks.push(check("Permutation group", "checked",
        "The app verifies closure, identity, generators and the complete bounded subgroup enumeration."),
      check("Galois correspondence", "checked",
        "Subgroup normality and index/degree products are checked; Sage verifies each fixed-field defining relation."));
      mode = "CHECKED";
      break;
    }
    case "sage.groebner.compute":
      facts.push(fact("Generators", list(params.polynomials)), fact("Gröbner basis", list(result.basis)));
      checks.push(check("Basis certificate", "reported", "Sage returned the basis; generator reductions and a Gröbner certificate are not recorded."));
      break;
    case "sage.ideal.groebner":
      facts.push(fact("Ideal generators", list(params.generators)), fact("Gröbner basis", list(result.basis)));
      checks.push(check("Basis computation", "reported", "Sage computed this basis in the pinned ambient ring and order."));
      break;
    case "sage.ideal.eliminate":
      facts.push(fact("Eliminated variables", list(result.eliminate)), fact("Elimination basis", list(result.basis)));
      checks.push(check("Elimination computation", "reported", "Sage computed the elimination ideal from the pinned generators."));
      break;
    case "sage.ideal.membership":
      facts.push(fact("Polynomial", text(result.polynomial)), fact("Member", result.member ? "Yes" : "No"),
        fact("Normal form", text(result.normalForm)), fact("Gröbner basis", list(result.basis)));
      checks.push(check("Normal form status", "checked", "Member status agrees with whether the returned normal form is zero."),
        check("Ideal reduction", "reported", "Sage computed the normal form from the pinned ideal; no reduction witness is retained."));
      break;
    case "sage.ideal.quotientDimension":
      facts.push(fact("Quotient", text(result.quotientPresentation)), fact("Krull dimension", text(result.dimension)));
      checks.push(check("Dimension computation", "reported", "Sage computed the dimension of the pinned ideal and quotient."));
      break;
    case "sage.ideal.syzygies":
      facts.push(fact("Ideal generators", list(params.generators)),
        fact("Generator syzygies", matrix(result.syzygies)));
      checks.push(check("Syzygy identities", "reported",
        "The Sage worker checked that every returned row annihilates the pinned generators; the app checks its shape and identity."));
      break;
    case "sage.ideal.hilbertSeries":
      facts.push(fact("Standard graded quotient", "R/I"), fact("Hilbert series", text(result.series)),
        fact("Hilbert numerator", text(result.numerator)), fact("Krull dimension", text(result.dimension)));
      checks.push(check("Grading and Hilbert computation", "reported",
        "The pinned generators passed the conservative homogeneous syntax gate; Sage checked homogeneity and computed the standard graded quotient series."));
      break;
    case "sage.ideal.radical":
      facts.push(fact("Ideal generators", list(params.generators)), fact("Radical Gröbner basis", list(result.basis)));
      checks.push(check("Radical computation", "reported",
        "Sage checked that the returned ideal is radical and contains the pinned generators; the app checks its shape and identity."));
      break;
    case "sage.ideal.primaryDecomposition":
      facts.push(fact("Primary components", matrix(result.components)),
        fact("Associated primes", matrix(result.associatedPrimes)));
      checks.push(check("Primary decomposition", "reported",
        "Sage checked each component is primary and their intersection equals the pinned ideal. Associated primes are the component radicals."));
      break;
    case "sage.ideal.hilbertPolynomial":
      facts.push(fact("Standard graded quotient", "R/I"),
        fact("Hilbert polynomial", text(result.hilbertPolynomial)), fact("Krull dimension", text(result.dimension)));
      checks.push(check("Grading and Hilbert computation", "reported",
        "The pinned generators passed the conservative homogeneous syntax gate; Sage checked homogeneity and computed the Hilbert polynomial."));
      break;
    case "sage.matrix.linear_dossier":
      facts.push(fact("Source matrix", matrix(result.sourceMatrix)), fact("Rank", text(result.rank)),
        fact("RREF", matrix(result.reducedRowEchelonForm)),
        fact("Pivot columns", list(result.pivotColumns)), fact("Kernel basis", matrix(result.kernelBasis)),
        fact("Image basis", matrix(result.imageBasis)),
        fact("Minimal polynomial", text(result.minimalPolynomial)),
        fact("Characteristic polynomial", text(result.characteristicPolynomial)));
      checks.push(check("Kernel and image witnesses", "checked", "The core parser checks A·v=0, the canonical RREF kernel basis and image pivot columns."),
        check("Full matrix equivalence", "reported", "RREF row equivalence and polynomial identities are not independently certified."));
      break;
    case "sage.matrix.integer_forms": {
      const smith = result.smith as { form: string[][]; diagonal: string[]; transformations: { status: string; reason?: string } };
      const hermite = result.hermite as { form: string[][]; transformation: { status: string; reason?: string } };
      const cokernel = result.cokernel as { freeRank: number; torsionOrders: string[] };
      facts.push(fact("Source matrix", matrix(result.sourceMatrix)), fact("Rank", text(result.rank)),
        fact("Smith form", matrix(smith.form)), fact("Smith diagonal", smith.diagonal),
        fact("Hermite form", matrix(hermite.form)), fact("Cokernel free rank", text(cokernel.freeRank)),
        fact("Cokernel torsion", cokernel.torsionOrders.length ? cokernel.torsionOrders : "None"));
      const smithVerified = smith.transformations.status === "verified";
      const hermiteVerified = hermite.transformation.status === "verified";
      checks.push(check("Smith transformation", smithVerified ? "checked" : "unavailable", smithVerified
        ? "Unimodular U and V satisfy U·A·V=D under exact core validation." : smith.transformations.reason ?? "No transformation supplied."),
      check("Hermite transformation", hermiteVerified ? "checked" : "unavailable", hermiteVerified
        ? "Unimodular U satisfies U·A=H under exact core validation." : hermite.transformation.reason ?? "No transformation supplied."),
      check("Smith invariants", "checked", "Diagonal divisibility, rank and cokernel decomposition match the parsed result."));
      if (smithVerified && hermiteVerified) mode = "CHECKED";
      break;
    }
  }
  const execution: InspectorFact[] = [
    fact("Operation", operation), fact("Output schema", evidence.request.outputSchema),
    fact("Backend", evidence.runtime.backend), fact("Sage version", evidence.runtime.version),
    fact("Job ID", evidence.runtime.jobId), fact("Elapsed", `${evidence.runtime.elapsedMs} ms`),
    fact("Result hash", evidence.resultHash),
    fact("Warnings", evidence.runtime.warnings.length ? evidence.runtime.warnings : "None"),
    fact("Algorithm", "Not reported"), fact("Proof settings", "Not recorded"),
  ];
  const certificate = evidence.certificate;
  if (certificate) execution.push(
    fact("Certificate", `v${certificate.schemaVersion} · ${certificate.contentHash}`),
    fact("Input schema", certificate.operation.inputSchema),
    fact("Request hash", certificate.requestHash),
    fact("Pinned sources", certificate.sources.map((source) =>
      `${source.objectId}@${source.revision} · ${source.contentHash}`)),
    fact("Input size", `${certificate.inputBytes} bytes`),
    fact("Output size", `${certificate.outputBytes} bytes`),
    fact("Outcome", `${certificate.outcome.status} · ${certificate.outcome.representation} representation`),
    fact("Certificate checks", certificate.verifier.checks),
    fact("Mathematical proof", "Not claimed by this execution certificate"),
    fact("Subsystem", certificate.runtime.subsystem
      ? `${certificate.runtime.subsystem} ${certificate.runtime.subsystemVersion ?? ""}`.trim() : "Not reported"),
    fact("Peak memory", certificate.runtime.peakMemoryBytes === null ? "Not measured" : `${certificate.runtime.peakMemoryBytes} bytes`),
    fact("Recorded limits", certificate.limits
      ? `${certificate.limits.profile} · ${certificate.limits.wallTimeMs} ms · ${certificate.limits.maxResultBytes} bytes output`
      : "Not recorded"));
  else execution.push(fact("Certificate", "Legacy evidence · no execution certificate"));
  if (operation.startsWith("sage.ideal.")) {
    const budget = params.budget as Record<string, unknown> | undefined;
    execution.push(fact("Ideal budget", budget ? text(budget.profile) : "Legacy fixed worker limits"));
    if (budget) execution.push(fact("Wall time cap", `${text(budget.wallTimeMs)} ms`),
      fact("Degree cap", text(budget.maxDegree)),
      fact("Terms per polynomial cap", text(budget.maxTermsPerPolynomial)),
      fact("Result byte cap", text(budget.maxResultBytes)));
  }
  return { qualification, title, result: facts, structure, checks,
    mode: checks.some(item => item.status === "failed") ? "FAILED" : mode, execution };
};
