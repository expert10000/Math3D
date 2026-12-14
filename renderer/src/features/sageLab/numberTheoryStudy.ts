import { canonicalJsonStringify, parseSagePadicInput, parseSageLocalExtensionInput,
  type Math3DProject, type PadicRational, type ProjectAlgebraEvidence,
  type SageSquarefreeLocalGenerator, type SagePadicResult } from "@math3d/core";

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

export function formatSquarefreeGeneratorImage({ multiplier, offset, denominator }: SageSquarefreeLocalGenerator) {
  const term = multiplier === "1" ? "θ" : `${multiplier}θ`;
  const numerator = offset === "0" ? term : `${offset.replace(/^-/, "−")} + ${term}`;
  return denominator === 1 ? numerator : `(${numerator})/${denominator}`;
}

export function formatIntegralElement([x, y]: readonly [bigint, bigint], generator = "ω"): string {
  if (y === 0n) return String(x);
  const magnitude = y < 0n ? -y : y;
  const term = magnitude === 1n ? generator : `${magnitude}${generator}`;
  if (x === 0n) return y < 0n ? `−${term}` : term;
  return `${x} ${y < 0n ? "−" : "+"} ${term}`;
}

export function numberTheoryStudyLabel(project: Math3DProject | null, evidence: ProjectAlgebraEvidence) {
  if (numberTheoryStudyKind(evidence) === "padic") {
    const { a, b, domain, prime, precision, hensel } = parseSagePadicInput(evidence.request.params);
    const right = exactFraction(b).replace(/^-/, "−");
    const operands = `${exactFraction(a).replace(/^-/, "−")} ${right.startsWith("−") ? `− ${right.slice(1)}` : `+ ${right}`}`;
    const root = (evidence.result as SagePadicResult).hensel;
    const lift = root && "kind" in root ? ` · Hensel candidates [${root.coefficients.join(", ")}], seed ${root.seed}`
      : hensel ? " · Hensel lift" : "";
    return `${domain === "Zp" ? "ℤ" : "ℚ"} at p=${prime} · ${operands} · ${precision} digits${lift}`;
  }
  const { prime, precision } = parseSageLocalExtensionInput(evidence.request.params);
  return `${studyTargetLabel(project, evidence)} · p=${prime} · ${precision} digits`;
}

export function padicComparisonBaselines(project: Math3DProject | null, study: ProjectAlgebraEvidence,
  preferredId?: string) {
  const { precision, ...inputs } = parseSagePadicInput(study.request.params);
  const signature = canonicalJsonStringify(inputs);
  const baselines = new Map<number, ProjectAlgebraEvidence>();
  for (const candidate of project?.algebraEvidence ?? []) {
    if (candidate.request.operation !== study.request.operation) continue;
    const { precision: candidatePrecision, ...candidateInputs } = parseSagePadicInput(candidate.request.params);
    if (candidatePrecision >= precision || canonicalJsonStringify(candidateInputs) !== signature) continue;
    if (!baselines.has(candidatePrecision) || candidate.id === preferredId) baselines.set(candidatePrecision, candidate);
  }
  return [...baselines].sort(([left], [right]) => right - left);
}
