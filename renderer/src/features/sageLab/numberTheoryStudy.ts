import { canonicalJsonStringify, parseSagePadicInput, parseSageLocalExtensionInput,
  type Math3DProject, type PadicRational, type ProjectAlgebraEvidence } from "@math3d/core";

export function numberTheoryStudyKind(evidence: ProjectAlgebraEvidence) {
  if (evidence.request.operation === "sage.numberTheory.padic") return "padic";
  if (evidence.request.operation === "sage.numberField.localExtensions") return "extensions";
  return null;
}

export function studyTargetLabel(project: Math3DProject | null, evidence: ProjectAlgebraEvidence) {
  const { objectId, revision } = evidence.request.target;
  return project?.algebraObjects?.find((entry) => entry.id === objectId)?.revisions[revision - 1]?.label ?? objectId;
}

export function exactFraction({ numerator, denominator }: PadicRational) {
  return denominator === "1" ? numerator : `${numerator}/${denominator}`;
}

export function numberTheoryStudyLabel(project: Math3DProject | null, evidence: ProjectAlgebraEvidence) {
  if (numberTheoryStudyKind(evidence) === "padic") {
    const { a, b, domain, prime, precision, hensel } = parseSagePadicInput(evidence.request.params);
    const right = exactFraction(b).replace(/^-/, "−");
    const operands = `${exactFraction(a).replace(/^-/, "−")} ${right.startsWith("−") ? `− ${right.slice(1)}` : `+ ${right}`}`;
    return `${domain === "Zp" ? "ℤ" : "ℚ"} at p=${prime} · ${operands} · ${precision} digits${hensel ? " · Hensel lift" : ""}`;
  }
  const { prime, precision } = parseSageLocalExtensionInput(evidence.request.params);
  return `${studyTargetLabel(project, evidence)} · p=${prime} · ${precision} digits`;
}

export function padicComparisonBaseline(project: Math3DProject | null, study: ProjectAlgebraEvidence,
  preferredId?: string) {
  const { precision, ...inputs } = parseSagePadicInput(study.request.params);
  const signature = canonicalJsonStringify(inputs);
  let baseline: ProjectAlgebraEvidence | undefined;
  let bestPrecision = -1;
  for (const candidate of project?.algebraEvidence ?? []) {
    if (candidate.request.operation !== study.request.operation) continue;
    const { precision: candidatePrecision, ...candidateInputs } = parseSagePadicInput(candidate.request.params);
    if (candidatePrecision >= precision || canonicalJsonStringify(candidateInputs) !== signature) continue;
    if (candidate.id === preferredId) return candidate;
    if (candidatePrecision > bestPrecision) {
      baseline = candidate;
      bestPrecision = candidatePrecision;
    }
  }
  return baseline;
}
