import { parseSagePadicInput, parseSageLocalExtensionInput,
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
