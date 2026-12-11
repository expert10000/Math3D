import { createSplineDefinition, type CanonicalSplineDefinition, type SplineDefinitionInput } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { distance, point3 } from "./curveNumericalWorkflows";
import { curveFromSceneDefinition } from "./curveScene";
import { makeWorkflowEvidence, workflowSource, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";

export const FITTED_SPLINE_EDIT_LIMITS = { controls: 256, observations: 8192 } as const;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonnegative = (value: unknown): value is number => finite(value) && value >= 0;
const savedUnit = (value: unknown) => typeof value === "string" ? value.trim() : undefined;

type ArchivedFit = {
    spline: CanonicalSplineDefinition;
    tolerance: number;
    positionUnit?: string;
    parameterUnit?: string;
    maximum: number;
    rms: number;
    accepted: boolean;
    points: unknown;
    parameters: unknown;
    artifactId: unknown;
};

export function readArchivedFit(definition: CanonicalCurveDefinition): ArchivedFit {
    const raw = definition.source.settings?.fitStudy;
    if (typeof raw !== "string") throw new Error("This spline has no saved fit observations.");
    const data = JSON.parse(raw) as {
        version?: number;
        spline?: SplineDefinitionInput;
        options?: { tolerance?: unknown; units?: unknown; parameterization?: unknown };
        source?: { units?: { parameter?: unknown } };
        maximum?: unknown;
        rms?: unknown;
        accepted?: unknown;
        points?: unknown;
        parameters?: unknown;
        artifactId?: unknown;
    } | null;
    if (data?.version !== 1 || !data.spline || !nonnegative(data.options?.tolerance)
        || !nonnegative(data.maximum) || !nonnegative(data.rms) || typeof data.accepted !== "boolean")
        throw new Error("The saved creation fit is incomplete or invalid. Its tolerance cannot be rechecked.");
    return {
        spline: createSplineDefinition(data.spline),
        tolerance: data.options.tolerance,
        positionUnit: savedUnit(data.options.units),
        parameterUnit: data.options.parameterization === "provided" ? savedUnit(data.source?.units?.parameter) : "normalized chord parameter",
        maximum: data.maximum,
        rms: data.rms,
        accepted: data.accepted,
        points: data.points,
        parameters: data.parameters,
        artifactId: data.artifactId,
    };
}

export function executeFitRecheck(definition: CanonicalCurveDefinition): CurveWorkflowEvidence {
    const archive = readArchivedFit(definition);
    const curve = curveFromSceneDefinition(definition);
    if (!("spline" in curve) || curve.dimension !== archive.spline.dimension)
        throw new Error("The current spline dimension must match the saved fit.");
    if (archive.positionUnit !== definition.units.position || archive.parameterUnit !== definition.units.parameter)
        throw new Error("The current spline units must match the saved fit.");
    if (curve.domain.tMin !== archive.spline.domain.tMin || curve.domain.tMax !== archive.spline.domain.tMax)
        throw new Error("The current spline parameter domain must match the saved fit.");

    const { points, parameters } = archive;
    if (!Array.isArray(points) || !Array.isArray(parameters) || points.length !== parameters.length
        || points.length < 2 || points.length > FITTED_SPLINE_EDIT_LIMITS.observations)
        throw new Error("The saved fit needs between 2 and 8192 observations with matching recorded parameters.");

    let worst = -1;
    let maximum = -1;
    const residuals = points.map((point: { x?: unknown; y?: unknown; z?: unknown } | null, index) => {
        const t: unknown = parameters[index];
        if (!point || !finite(point.x) || !finite(point.y) || curve.dimension === 3 && !finite(point.z))
            throw new Error(`Saved fit observation ${index + 1} is missing finite coordinates.`);
        if (!finite(t) || t < curve.domain.tMin || t > curve.domain.tMax)
            throw new Error(`Recorded parameter for observation ${index + 1} is outside the spline domain or invalid.`);
        const residual = distance(point3(curve.eval(t)), { x: point.x, y: point.y, z: curve.dimension === 3 ? Number(point.z) : 0 });
        if (!Number.isFinite(residual)) throw new Error(`Could not measure a finite residual at observation ${index + 1}.`);
        if (residual > maximum) {
            worst = index;
            maximum = residual;
        }
        return residual;
    });
    const rms = maximum === 0 ? 0 : maximum * (Math.hypot(...residuals.map(value => value / maximum)) / Math.sqrt(residuals.length));
    const point = points[worst];
    return makeWorkflowEvidence({
        kind: "fit",
        label: `Fit recheck: ${definition.identity.label} r${definition.identity.curveRevision}`,
        sources: [workflowSource(definition)],
        settings: { operation: "fit-recheck", tolerance: archive.tolerance,
            creationArtifactId: typeof archive.artifactId === "string" ? archive.artifactId : null },
        method: "Evaluated this spline revision at every archived observation parameter and measured the Euclidean residual to the corresponding saved point.",
        warnings: ["Tolerance applies to the recorded observations at their saved parameters. Residuals may differ at other points or parameters."],
        summary: {
            "Position unit": definition.units.position,
            "Original tolerance": archive.tolerance,
            "Observations measured": residuals.length,
            "Maximum residual at creation": archive.maximum,
            "RMS residual at creation": archive.rms,
            "Tolerance met at creation": archive.accepted,
            "Current maximum residual": maximum,
            "Current RMS residual": rms,
            "Current fit meets tolerance": maximum <= archive.tolerance,
            "Worst observation": worst + 1,
            "Worst parameter": parameters[worst],
        },
        columns: ["Worst observation", "Recorded parameter", "Observed x", "Observed y", "Observed z", "Current residual"],
        rows: [[worst + 1, parameters[worst], point.x, point.y, curve.dimension === 3 ? point.z : 0, maximum]],
        series: [],
    });
}

export function fitRecheckMatches(evidence: CurveWorkflowEvidence, definition: CanonicalCurveDefinition): boolean {
    const { settings, sources } = evidence;
    return evidence.kind === "fit" && !!settings && typeof settings === "object" && "operation" in settings
        && settings.operation === "fit-recheck" && sources.length === 1
        && sources[0].id === definition.identity.curveId && sources[0].revision === definition.identity.curveRevision
        && sources[0].fingerprint === definition.fingerprint
        && typeof evidence.summary["Current fit meets tolerance"] === "boolean"
        && finite(evidence.summary["Current maximum residual"]) && finite(evidence.summary["Current RMS residual"]);
}
