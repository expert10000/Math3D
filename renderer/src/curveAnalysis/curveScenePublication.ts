import type { CurveAnalysisWorkspaceDocument } from "./persistence";
import type { CurveReportSnapshot } from "./curveReportSnapshot";
import { curveReportPublicationHtml } from "./curveReportPublication";
import { reportEscape } from "./curveReportChart";
import { curveReportNumber as n } from "./curveReport";
import { workflowEvidenceHtml } from "./curveWorkflowEvidence";

export function curveScenePublicationHtml(study: CurveAnalysisWorkspaceDocument["sceneStudies"][number], reports: readonly CurveReportSnapshot[]): string {
    const rows=study.rows.map(row=>({row,report:reports.find(report=>report.id===row.reportId)}));
        const documents = rows.filter(r => r.report).map(r => curveReportPublicationHtml(r.report!));
        const head = (documents[0]?.split("<body>")[0] ?? '<!doctype html><html><head><meta charset="utf-8"></head>').replace(/<title>.*?<\/title>/, `<title>${reportEscape(study.name)}</title>`);
        const inventory = `<header><h1>${reportEscape(study.name)}</h1><p>${rows.length} sources · ${new Date(study.createdAt).toISOString()}</p></header><h2>Scene inventory and provenance</h2><table><thead><tr><th>Curve</th><th>Group</th><th>Visible / locked</th><th>Revision / availability</th></tr></thead><tbody>${rows.map(({ row, report }) => `<tr><td>${reportEscape(row.name)}</td><td>${reportEscape(row.group)}</td><td>${row.visible} / ${row.locked}</td><td>${report ? report.definition.identity.curveRevision : "retained report unavailable"}</td></tr>`).join("")}</tbody></table><p>Each curve retains its own units, domain and method. Lengths in different units are not summed or silently converted.</p>`;
        const lineage = `<h2>Recorded source recipes</h2>${rows.map(({ row }) => `<h3>${reportEscape(row.name)}</h3><p style="overflow-wrap:anywhere">${reportEscape(row.origin)}</p>`).join("")}`;
        const findings = (study.findings ?? []).map(f => `<h3>Sampled intersection findings</h3><p>${reportEscape(f.method)}</p><p>Tolerance: ${f.tolerance}. Sources: ${f.sources.map(s => `${reportEscape(s.id)} r${s.revision}`).join(" + ")}. ${f.sources.some(s => !rows.some(r => r.row.id === s.id && r.report?.definition.identity.curveRevision === s.revision)) ? "Historical source generation; this finding does not match every report revision." : "Source revisions match this study."}</p><table><thead><tr><th>t A</th><th>t B</th><th>x</th><th>y</th></tr></thead><tbody>${f.points.map(p => `<tr><td>${n(p.tA)}</td><td>${n(p.tB)}</td><td>${n(p.x)}</td><td>${n(p.y)}</td></tr>`).join("")}</tbody></table>`).join("");
        return `${head}<body>${inventory}${lineage}${findings}${(study.evidence??[]).filter(e=>!e.sources.length).map(workflowEvidenceHtml).join("")}${documents.map(d => `<section style="break-before:page">${d.split("<body>")[1].split("</body>")[0]}</section>`).join("")}</body></html>`;
}
