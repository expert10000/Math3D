import { canonicalJsonStringify, type CanonicalJsonValue } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { reportEscape as h } from "./curveReportChart";
import { curveDocumentFromLegacyDefinition } from "./curveDocumentAdapter";
export type EvidenceCell = string | number | boolean | null;
export type CurveWorkflowEvidence = {
    version: 1;
    id: string;
    kind: "source-edit" | "recipe" | "contacts" | "plane-crossings" | "arc-length" | "section-area" | "spline-edit" | "continuity" | "fit" | "exchange";
    label: string;
    createdAt: number;
    sources: {
        id: string;
        revision: number;
        fingerprint: string;
        name: string;
        definition: CanonicalCurveDefinition;
    }[];
    settings: CanonicalJsonValue;
    method: string;
    warnings: string[];
    summary: Record<string, EvidenceCell>;
    columns: string[];
    rows: EvidenceCell[][];
    series: {
        label: string;
        xLabel: string;
        yLabel: string;
        points: {
            x: number;
            y: number | null;
        }[];
    }[];
};
export function parseWorkflowEvidence(value: unknown): CurveWorkflowEvidence {
    const e = value as CurveWorkflowEvidence;
    if (!e || e.version !== 1 || typeof e.id !== "string" || typeof e.label !== "string" || !Number.isFinite(e.createdAt)
        || !["source-edit", "recipe", "contacts", "plane-crossings", "arc-length", "section-area", "spline-edit", "continuity", "fit", "exchange"].includes(e.kind) || typeof e.method !== "string"
        || !Array.isArray(e.sources) || e.sources.length > 128 || e.sources.some(s => typeof s.id !== "string" || !Number.isSafeInteger(s.revision) || typeof s.fingerprint !== "string" || typeof s.name !== "string" || s.definition?.version !== 1)
        || !Array.isArray(e.warnings) || !e.warnings.every(w => typeof w === "string") || !e.summary || typeof e.summary !== "object" || Array.isArray(e.summary) || Object.values(e.summary).some(v => v !== null && !['string', 'number', 'boolean'].includes(typeof v))
        || !Array.isArray(e.columns) || e.columns.length > 24 || !e.columns.every(c => typeof c === "string") || !Array.isArray(e.rows) || e.rows.length > 8192
        || e.rows.some(r => !Array.isArray(r) || r.length !== e.columns.length || r.some(c => c !== null && !['string', 'number', 'boolean'].includes(typeof c)))
        || !Array.isArray(e.series) || e.series.length > 8 || e.series.some(s => typeof s.label !== "string" || typeof s.xLabel !== "string" || typeof s.yLabel !== "string" || !Array.isArray(s.points) || s.points.length > 8192 || s.points.some(p => !Number.isFinite(p.x) || p.y !== null && !Number.isFinite(p.y))))
        throw new Error("Invalid retained Curve workflow evidence.");
    for (const source of e.sources) {
        const d = source.definition;
        if (d.identity?.curveId !== source.id || d.identity?.curveRevision !== source.revision || d.fingerprint !== source.fingerprint)
            throw new Error("Workflow source generation does not match its retained definition.");
        curveDocumentFromLegacyDefinition(d);
    }
    const raw = canonicalJsonStringify(e);
    if (new TextEncoder().encode(raw).length > 1024 * 1024)
        throw new Error("This Curve evidence exceeds 1 MiB. Reduce the input/sample budget before retaining it.");
    return JSON.parse(raw);
}
export function workflowSource(definition: CanonicalCurveDefinition): CurveWorkflowEvidence["sources"][number] { return { id: definition.identity.curveId, revision: definition.identity.curveRevision, fingerprint: definition.fingerprint, name: definition.identity.label, definition: JSON.parse(JSON.stringify(definition)) }; }
export function makeWorkflowEvidence(input: Omit<CurveWorkflowEvidence, "version" | "id" | "createdAt">): CurveWorkflowEvidence { return parseWorkflowEvidence({ version: 1, id: crypto.randomUUID(), createdAt: Date.now(), ...input }); }
export function workflowSeriesSvg(series: CurveWorkflowEvidence["series"][number]): string {
    const values = series.points.filter(p => p.y !== null);
    if (!values.length)
        return "<p>No valid plot values.</p>";
    const xs = values.map(p => p.x), ys = values.map(p => p.y!), xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
    const x = (v: number) => xmax === xmin ? 315 : 65 + 500 * (v - xmin) / Math.max(1e-30, xmax - xmin), y = (v: number) => ymax === ymin ? 107 : 175 - 135 * (v - ymin) / Math.max(1e-30, ymax - ymin);
    let valid = false;
    const path = series.points.map(p => { if (p.y === null) {
        valid = false;
        return "";
    } const command = `${valid ? "L" : "M"}${x(p.x).toFixed(2)},${y(p.y).toFixed(2)}`; valid = true; return command; }).join(" ");
    const markers = values.filter((_, i) => i % Math.max(1, Math.ceil(values.length / 64)) === 0).map(p => `<circle cx="${x(p.x)}" cy="${y(p.y!)}" r="2.5" fill="#087c87"/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 230" role="img" aria-label="${h(series.label)}"><rect width="640" height="230" fill="#fff"/><text x="65" y="18" font-size="12">${h(series.label)}</text><path d="M65 35V175H570" stroke="#b2c9d1" fill="none"/><path d="${path}" stroke="#087c87" fill="none" stroke-width="2"/>${markers}<text x="65" y="194" font-size="10">${h(xmin.toPrecision(5))}</text><text x="520" y="194" font-size="10">${h(xmax.toPrecision(5))}</text><text x="5" y="42" font-size="10">${h(ymax.toPrecision(5))}</text><text x="5" y="176" font-size="10">${h(ymin.toPrecision(5))}</text><text x="65" y="215" font-size="11">${h(series.xLabel)} / ${h(series.yLabel)}</text></svg>`;
}
export function workflowEvidenceHtml(e: CurveWorkflowEvidence): string {
    const display = (value: EvidenceCell) => typeof value === "number" ? value === 0 ? "0" : Math.abs(value) < .0001 || Math.abs(value) >= 1e7 ? value.toExponential(6) : Number(value.toPrecision(7)).toString() : value ?? "unavailable";
    const table = (heads: string[], rows: EvidenceCell[][]) => `<table><thead><tr>${heads.map(c => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(c => `<td>${h(display(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const definitions = e.sources.map(source => {
        const d = source.definition;
        let detail = `<h4>${h(source.name)} r${source.revision}: ${h(d.representation)} source</h4><p>${d.dimension}D; ${h(d.coordinateSystem)}; ${h(d.domain.parameter)} in [${h(display(d.domain.min))}, ${h(display(d.domain.max))}].</p>`;
        const formulas = Object.entries(d.source.expressions ?? {});
        if (formulas.length) detail += table(["Coordinate / definition", "Expression"], formulas);
        if (d.source.controlPoints?.length) {
            detail += `<p>Degree: ${h(d.source.settings?.degree ?? "unavailable")}. Knots: ${h((d.source.knots ?? []).map(n => display(n)).join(", "))}.</p>`;
            detail += table(["Control", "x", "y", ...(d.dimension === 3 ? ["z"] : []), "Weight"], d.source.controlPoints.slice(0, 64).map((p, i) => [i, p[0] ?? null, p[1] ?? null, ...(d.dimension === 3 ? [p[2] ?? null] : []), d.source.weights?.[i] ?? 1]));
            if (d.source.controlPoints.length > 64) detail += `<p>First 64 of ${d.source.controlPoints.length} controls shown; all controls are retained in source JSON.</p>`;
        } else if (d.source.points?.length) {
            detail += table(["Vertex", "x", "y", ...(d.dimension === 3 ? ["z"] : [])], d.source.points.slice(0, 32).map((p, i) => [i, p[0] ?? null, p[1] ?? null, ...(d.dimension === 3 ? [p[2] ?? null] : [])]));
            if (d.source.points.length > 32) detail += `<p>First 32 of ${d.source.points.length} vertices shown; all source vertices are retained in JSON.</p>`;
        }
        if (typeof d.source.settings?.recipe === "string") {
            try {
                const recipe = JSON.parse(d.source.settings.recipe);
                detail += `<p>Retained evaluator recipe: ${h(recipe.operation)}; branch ${h(Number(recipe.branch) + 1)}. Parameters: ${h(JSON.stringify(recipe.parameters))}.</p>`;
                if (Array.isArray(recipe.inputs)) detail += table(["Retained input", "Revision", "Representation", "Parameter domain"], recipe.inputs.map((input: CanonicalCurveDefinition) => [input.identity.label, input.identity.curveRevision, input.representation, `${input.domain.min} … ${input.domain.max}`]));
            } catch { detail += "<p>Recipe metadata is retained in source JSON; no reconstructed claim is made here.</p>"; }
        }
        if (typeof d.source.settings?.fitStudy === "string") {
            try {
                const fit = JSON.parse(d.source.settings.fitStudy);
                detail += `<p>Original fit generation: ${h(fit.scope ?? "Later source edits do not recompute the creation residuals.")}</p>` + table(["Fit quantity", "Recorded creation value"], [["Input points", fit.points?.length ?? null], ["Maximum residual", fit.maximum ?? null], ["RMS residual", fit.rms ?? null], ["Accepted at creation", fit.accepted ?? null]]);
            } catch { detail += "<p>Original fitting metadata is retained in source JSON.</p>"; }
        }
        return detail;
    }).join("");
    return `<section class="curve-workflow-evidence"><h2>${h(e.label)}</h2><p>${h(e.kind)} · ${new Date(e.createdAt).toISOString()} · evidence ${h(e.id)}</p><p>${h(e.method)}</p>${table(["Measurement", "Recorded value"], Object.entries(e.summary))}<h3>Settings</h3><p style="overflow-wrap:anywhere;white-space:pre-wrap">${h(JSON.stringify(e.settings, null, 2))}</p><h3>Source generations</h3>${table(["Curve", "ID / revision", "Units", "Domain"], e.sources.map(s => [s.name, `${s.id} r${s.revision}`, `${s.definition.units.position} / ${s.definition.units.parameter}`, `${s.definition.domain.min} … ${s.definition.domain.max}`]))}${definitions}${e.series.map(s => `<figure>${workflowSeriesSvg(s)}</figure>`).join("")}${table(e.columns, e.rows.slice(0, 128))}${e.rows.length > 128 ? `<p>First 128 of ${e.rows.length} rows shown; all rows and source definitions are retained in JSON/CSV.</p>` : ""}<p>Displayed measurements use seven significant digits; JSON/CSV retain full recorded precision.</p><ul>${e.warnings.map(w => `<li>${h(w)}</li>`).join("")}</ul></section>`;
}
export const workflowEvidenceCsv = (e: CurveWorkflowEvidence) => `# ${JSON.stringify({ id: e.id, kind: e.kind, method: e.method, settings: e.settings, sources: e.sources.map(s => ({ id: s.id, revision: s.revision, fingerprint: s.fingerprint, units: s.definition.units })) })}\n${[e.columns, ...e.rows].map(row => row.map(c => `"${String(c ?? "").replaceAll('"', '""')}"`).join(",")).join("\n")}`;
