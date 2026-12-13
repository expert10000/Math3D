import type { CurveNumericalSource } from "./curveNumericalStudy";
import { curveFromSceneDefinition, retainedCurveJoinGap } from "./curveScene";
import { analyzeArcLengthWorkflow, ARC_LENGTH_SAMPLE_BUDGET, type ArcLengthWorkflow } from "./curveNumericalWorkflows";
import { makeWorkflowEvidence, workflowSource, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";

export type ArchivedArcLengthStudy = {
    source: CurveNumericalSource;
    sourceEvidenceId: string;
    tolerance: number;
    budget: number;
    count: number;
};

export type ArcLengthBudgetComparisonRequest = ArchivedArcLengthStudy & {
    kind: "distance-budget-comparison";
    higherBudget: number;
};

export function archivedArcLengthStudy(evidence: CurveWorkflowEvidence): ArchivedArcLengthStudy | null {
    const { settings, sources } = evidence;
    if (evidence.kind !== "arc-length" || sources.length !== 1 || !settings || typeof settings !== "object" || !("budget" in settings))
        return null;
    if ("Join tolerance" in evidence.summary && evidence.summary["Global distance axis available"] === false)
        return null;
    const { operation, tolerance, budget, count } = settings;
    // Earlier distance studies could store the entered budget below the worker's minimum.
    const effectiveBudget = typeof budget === "number" && Number.isFinite(budget) ? Math.max(ARC_LENGTH_SAMPLE_BUDGET.min, budget) : NaN;
    if (operation !== undefined || typeof tolerance !== "number" || !Number.isFinite(tolerance) || tolerance / 4 <= 0
        || !Number.isInteger(effectiveBudget) || effectiveBudget > ARC_LENGTH_SAMPLE_BUDGET.max
        || typeof count !== "number" || !Number.isInteger(count) || count < 2 || count > 512)
        return null;
    const { name, definition } = sources[0];
    return { source: { name, definition }, sourceEvidenceId: evidence.id, tolerance, budget: effectiveBudget, count };
}

export function executeArcLengthBudgetComparison(
    request: ArcLengthBudgetComparisonRequest, progress: (phase: string) => void
): CurveWorkflowEvidence {
    const { source, sourceEvidenceId, tolerance, budget, count, higherBudget } = request;
    if (!Number.isInteger(higherBudget) || higherBudget <= budget || higherBudget > ARC_LENGTH_SAMPLE_BUDGET.max)
        throw new Error(`Enter a whole-number sample budget above ${budget} and at most ${ARC_LENGTH_SAMPLE_BUDGET.max}.`);

    const { definition, name } = source;
    const curve = curveFromSceneDefinition(definition);
    const joinGap = retainedCurveJoinGap(definition, curve.domain);
    if (joinGap) throw new Error(joinGap.message);
    progress(`Measuring the saved source with a budget of ${budget} samples`);
    const baseline = analyzeArcLengthWorkflow(curve, { tolerance, count, budget });
    progress(`Measuring the saved source with a budget of ${higherBudget} samples`);
    const higher = analyzeArcLengthWorkflow(curve, { tolerance, count, budget: higherBudget });

    const change = baseline.complete && higher.complete ? higher.length - baseline.length : null;
    const samplerWarnings = [...new Set([...baseline.warnings, ...higher.warnings])];
    // Invalid spans can produce a diagnostic for every probe. Keep the journal entry compact.
    const retainedWarnings = samplerWarnings.slice(0, 32);
    const row = (label: string, limit: number, study: ArcLengthWorkflow) => [
        label, limit, study.nodes.length, Number.isFinite(study.length) ? study.length : null, study.fineChordExcess,
        study.coverage * 100, study.sampleBudgetLimited, study.complete,
    ];
    return makeWorkflowEvidence({
        kind: "arc-length",
        label: `Arc-length budget comparison: ${name}`,
        sources: [workflowSource(definition)],
        settings: { operation: "budget-comparison", sourceEvidenceId, tolerance, refinementTolerance: tolerance / 4, budget, higherBudget, count },
        method: `Recomputed both budgets using the archived source and the same settings. Both rows report the refined run. ${higher.method}`,
        warnings: [
            ...(change === null ? ["Length change is unavailable because a complete distance axis could not be measured at both budgets."] : []),
            "Observed chord excess is an empirical refinement indicator.",
            ...retainedWarnings,
            ...(retainedWarnings.length < samplerWarnings.length
                ? [`Omitted ${samplerWarnings.length - retainedWarnings.length} further sampling diagnostics from the report.`] : []),
        ],
        summary: {
            "Original study ID": sourceEvidenceId,
            "Position unit": definition.units.position,
            "Refined target": tolerance / 4,
            "Change in estimated length": change,
        },
        columns: ["Run", "Sample budget", "Refined samples", "Estimated length", "Observed chord excess",
            "Valid parameter coverage (%)", "Sample budget limited", "Complete distance axis"],
        rows: [row("Original budget", budget, baseline), row("Higher budget", higherBudget, higher)],
        series: [],
    });
}
