import { curveFromSceneDefinition, isDirectRecordedPolyline, retainedCurveJoinGap, scenePolylinePath } from "./curveScene";
import { analyzeArcLengthWorkflow, analyzeCurveContacts, analyzeRecordedPairContacts, analyzeRecordedSelfContacts, ARC_LENGTH_SAMPLE_BUDGET, type ArcLengthWorkflow, type CurveContactStudy } from "./curveNumericalWorkflows";
import { makeWorkflowEvidence, workflowSource, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";
import type { CanonicalCurveDefinition } from "./contracts";
import { executeArcLengthBudgetComparison, type ArcLengthBudgetComparisonRequest } from "./curveArcLengthBudgetComparison";
import { executeFitRecheck } from "./curveFitRecheck";
import { measureCurveSectionArea, type CurveSectionAreaResult, type CurveSectionAreaSource } from "./curveSectionArea";
import { measureCurvePlaneCrossings, type CurvePlaneCrossingResult, type CurvePlaneSettings } from "./curvePlaneCrossings";
import { analyzeRecordedEdgeDistance, type RecordedEdgeDistanceStudy } from "./curveRecordedEdgeDistance";

export type CurveNumericalSource = { name: string; definition: CanonicalCurveDefinition };
export type CurveNumericalRequest = ({ tolerance: number; budget: number } & (
    { kind: "contacts"; sources: CurveNumericalSource[]; contactMode: "pair" | "self" | "closest"; refine: boolean }
    | { kind: "distance"; source: CurveNumericalSource; count: number }
    | ArcLengthBudgetComparisonRequest
)) | { kind: "fit-recheck"; definition: CanonicalCurveDefinition }
    | { kind: "section-area"; sources: CurveSectionAreaSource[] }
    | { kind: "plane-crossings"; definition: CanonicalCurveDefinition; settings: CurvePlaneSettings };
type ContactGridSummary = Pick<CurveContactStudy, "tolerance" | "coverageA" | "coverageB" | "samplesA" | "samplesB" | "samplingLimited" | "contacts"> & {
    closestDistance: number | null;
};
export type CurveNumericalResult = { evidence: CurveWorkflowEvidence; notice: string } & (
    { kind: "contacts"; study: CurveContactStudy; requested: ContactGridSummary | null }
    | { kind: "distance"; definition: CanonicalCurveDefinition; study: ArcLengthWorkflow | RecordedEdgeDistanceStudy }
    | { kind: "distance-unavailable" }
    | { kind: "distance-budget-comparison" | "fit-recheck" }
    | ({ kind: "section-area" } & CurveSectionAreaResult)
    | ({ kind: "plane-crossings" } & CurvePlaneCrossingResult)
);
export type CurveNumericalMessage =
    { type: "progress"; phase: string } | { type: "result"; result: CurveNumericalResult } | { type: "error"; message: string };

export const CURVE_NUMERICAL_LIMITS = { inputBytes: 4 * 1024 * 1024, outputBytes: 4 * 1024 * 1024, timeoutMs: 45_000 };

export function checkCurveNumericalInput(request: CurveNumericalRequest) {
    if (JSON.stringify(request).length * 2 > CURVE_NUMERICAL_LIMITS.inputBytes)
        throw new Error("Curve laboratory inputs exceed 4 MiB. Simplify the source definitions.");
}

export function executeCurveNumericalStudy(request: CurveNumericalRequest, progress: (phase: string) => void = () => {}): CurveNumericalResult {
    if (request.kind === "fit-recheck") {
        progress("Checking the spline at its saved observation parameters");
        const evidence = executeFitRecheck(request.definition);
        return { kind: request.kind, evidence, notice: "Fit recheck ready." };
    }
    if (request.kind === "section-area") {
        progress("Measuring selected section boundaries");
        return { kind: request.kind, ...measureCurveSectionArea(request.sources), notice: "Section area ready." };
    }
    if (request.kind === "plane-crossings") {
        progress("Scanning the active Curve for plane crossings");
        return { kind: request.kind, ...measureCurvePlaneCrossings(request.definition, request.settings), notice: "Plane crossing study ready." };
    }
    const { tolerance, budget } = request;
    if (request.kind === "distance-budget-comparison") {
        const evidence = executeArcLengthBudgetComparison(request, progress);
        return { kind: request.kind, evidence, notice: "Sample budget comparison ready." };
    }
    if (request.kind === "contacts") {
        const { sources, contactMode, refine } = request;
        if (sources.length !== (contactMode === "self" ? 1 : 2))
            throw new Error("Choose the active source for self-intersections, or select exactly two sources in order.");
        if (sources.some(s => s.definition.units.position !== sources[0].definition.units.position || s.definition.coordinateSystem !== sources[0].definition.coordinateSystem))
            throw new Error("Contact sources must share position units and coordinates.");
        const recorded = sources.every(({ definition }) => isDirectRecordedPolyline(definition));
        progress(recorded ? "Comparing recorded polyline edges" : "Computing contacts");
        const a = curveFromSceneDefinition(sources[0].definition);
        const b = contactMode === "self" ? a : curveFromSceneDefinition(sources[1].definition);
        const paths = recorded ? sources.map(({ definition }) => scenePolylinePath(definition)) : null;
        const analyze = (target: number) => {
            if (!paths) return analyzeCurveContacts(a, b, { mode: contactMode, tolerance: target, budget });
            return contactMode === "self" ? analyzeRecordedSelfContacts(a, paths[0], target)
                : analyzeRecordedPairContacts(a, b, paths[0], paths[1], target, contactMode);
        };
        const study = analyze(tolerance);
        if (refine) progress("Checking contacts at one quarter of the tolerance");
        const recordedClosest = study.recordedEdges && study.mode === "closest";
        // Recorded closest points do not depend on tolerance. Compare the minimum to both
        // thresholds without running the same potentially million-pair search twice.
        const fine = !refine ? null : recordedClosest && tolerance / 4 > 0
            ? { ...study, tolerance: tolerance / 4 } : analyze(tolerance / 4);
        const rows: ReadonlyArray<readonly [string, CurveContactStudy["contacts"][number]]> = [
            ...study.contacts.map(c => ["requested", c] as const),
            ...(fine?.contacts.map(c => ["refined", c] as const) ?? []),
        ];
        const evidence = makeWorkflowEvidence({ kind: "contacts", label: `${contactMode} contact study: ${sources.map(s => s.name).join(" + ")}`, sources: sources.map(s => workflowSource(s.definition)),
            settings: { tolerance, ...(recorded ? { geometry: "recorded-edges" } : { budget }), mode: contactMode, refinementTolerance: fine?.tolerance ?? null },
            method: study.method, warnings: [...new Set([...study.warnings, ...(fine?.warnings ?? [])])],
            summary: {
                "Requested candidates": study.contacts.length, "Refined candidates": fine?.contacts.length ?? null,
                "Requested closest distance": study.closest?.residual ?? null, "Refined closest distance": fine?.closest?.residual ?? null,
                ...(recordedClosest ? {
                    "Within requested tolerance": study.closest ? study.closest.residual <= study.tolerance : null,
                    "Within refined tolerance": fine?.closest ? fine.closest.residual <= fine.tolerance : null,
                } : {}),
                "Requested valid coverage A": study.coverageA, "Requested valid coverage B": study.coverageB,
                "Refined valid coverage A": fine?.coverageA ?? null, "Refined valid coverage B": fine?.coverageB ?? null,
                ...(recorded ? contactMode === "self" ? { "Recorded edges": study.samplesA - 1 } : {
                    "Recorded edges A": study.samplesA - 1, "Recorded edges B": study.samplesB - 1,
                } : {
                    "Requested samples A": study.samplesA, "Requested samples B": study.samplesB,
                    "Refined samples A": fine?.samplesA ?? null, "Refined samples B": fine?.samplesB ?? null,
                    "Requested sampling limited": study.samplingLimited, "Refined sampling limited": fine?.samplingLimited ?? null,
                }),
                "Position unit": sources[0].definition.units.position,
            },
            columns: ["Study", "Class", "t A", "t B", "x A", "y A", "z A", "x B", "y B", "z B", "Residual", "Interval A", "Interval B"],
            rows: rows.map(([level, c]) => [level, c.kind, c.tA, c.tB, c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, c.residual, c.intervalA?.join(" … ") ?? null, c.intervalB?.join(" … ") ?? null]),
            series: [{ label: fine ? "Refined candidate residuals" : "Requested candidate residuals", xLabel: "candidate index", yLabel: sources[0].definition.units.position, points: (fine ?? study).contacts.map((c, i) => ({ x: i, y: c.residual })) }] });
        const requested = fine ? {
            tolerance: study.tolerance, contacts: study.contacts, closestDistance: study.closest?.residual ?? null,
            coverageA: study.coverageA, coverageB: study.coverageB, samplesA: study.samplesA, samplesB: study.samplesB,
            samplingLimited: study.samplingLimited,
        } : null;
        const comparison = fine ? ` and ${fine.contacts.length} refined-tolerance` : "";
        return { kind: "contacts", study: fine ?? study, requested, evidence,
            notice: `Retained ${contactMode} evidence with ${study.contacts.length} requested-tolerance${comparison} candidates.` };
    }
    const {definition, name} = request.source;
    const {count} = request;
    if (isDirectRecordedPolyline(definition)) {
        progress("Measuring recorded edges and locating equal-distance samples");
        const study = analyzeRecordedEdgeDistance(definition, count);
        const evidence = makeWorkflowEvidence({
            kind: "arc-length", label: `Recorded-edge distance: ${name}`, sources: [workflowSource(definition)],
            settings: { operation: "recorded-edge-distance", count },
            method: "Summed the stored polyline edges and inverted cumulative segment lengths by linear interpolation.",
            warnings: study.complete ? [] : ["A global distance axis requires a finite, nonzero recorded length."],
            summary: { "Recorded-edge length": Number.isFinite(study.length) ? study.length : null,
                "Recorded segments": study.segments, "Global distance axis available": study.complete,
                "Position unit": definition.units.position },
            columns: ["t", "s", "x", "y", "z"],
            rows: study.equalSamples.map(({ t, s, position }) => [t, s, position.x, position.y, position.z]),
            series: [],
        });
        return { kind: "distance", definition, study, evidence, notice: study.complete
            ? `Retained ${study.equalSamples.length} equal-distance samples from recorded edges.`
            : "Recorded length has no usable global distance axis." };
    }
    const effectiveBudget = Math.max(ARC_LENGTH_SAMPLE_BUDGET.min, budget);
    const settings = { tolerance, refinementTolerance: tolerance / 4, count, budget: effectiveBudget };
    const curve = curveFromSceneDefinition(definition);
    const joinGap = retainedCurveJoinGap(definition, curve.domain);
    if (joinGap) {
        const evidence = makeWorkflowEvidence({
            kind: "arc-length", label: `Arc-length study: ${name}`, sources: [workflowSource(definition)], settings,
            method: "Checked the chosen endpoints of the retained join recipe before measuring distance.",
            warnings: [joinGap.message],
            summary: { "Global distance axis available": false, "Join endpoint gap": joinGap.gap,
                "Join tolerance": joinGap.tolerance, "Position unit": definition.units.position },
            columns: [], rows: [], series: [],
        });
        return { kind: "distance-unavailable", evidence, notice: joinGap.message };
    }
    progress("Computing arc length and equal-distance samples");
    const study = analyzeArcLengthWorkflow(curve, { tolerance, count, budget: effectiveBudget });
    const evidence = makeWorkflowEvidence({ kind: "arc-length", label: `Arc-length study: ${name}`, sources: [workflowSource(definition)], settings, method: study.method, warnings: study.warnings,
        summary: {
            "Fine length estimate": study.length, "Coarse length estimate": study.coarseLength, "Successive difference": study.difference,
            "Requested observed chord excess": study.coarseChordExcess, "Refined observed chord excess": study.fineChordExcess,
            "Requested samples": study.coarseSamples, "Refined samples": study.nodes.length, "Same sample grid": study.sameGrid,
            "Sampling limited": study.samplingLimited, "Sample budget limited refinement": study.sampleBudgetLimited,
            "Requested valid parameter coverage": study.coarseCoverage, "Valid parameter coverage": study.coverage,
            "Global distance axis available": study.complete, "Closure gap": Number.isFinite(study.seamGap) ? study.seamGap : null,
            "Maximum interval-spacing residual": study.complete ? study.spacing.max : null,
            "RMS interval-spacing residual": study.complete ? study.spacing.rms : null, "Position unit": definition.units.position,
        },
        columns: ["t", "s", "x", "y", "z", "Interval length", "Spacing residual"], rows: study.equalSamples.map(s => [s.t, s.s, s.position.x, s.position.y, s.position.z, s.intervalLength, s.residual]),
        series: [{ label: "Equal-distance spacing residuals", xLabel: `distance (${definition.units.position})`, yLabel: definition.units.position, points: study.equalSamples.slice(1).map(s => ({ x: s.s, y: s.residual })) }] });
    return { kind: "distance", definition, study, evidence,
        notice: study.complete ? `Retained ${study.equalSamples.length} equal-distance samples and refinement diagnostics.` : "Retained partial-path diagnostics; global distance sampling is withheld." };
}
