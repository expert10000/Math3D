import { CurveSceneEvidence } from "./CurveSceneEvidence";
import { workflowEvidenceHtml } from "../curveAnalysis/curveWorkflowEvidence";
import { useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curveFromSceneDefinition, sceneOriginStatus } from "../curveAnalysis/curveScene";
import { analyzeCurveReport, curveReportReliability, DEFAULT_REPORT_SETTINGS } from "../curveAnalysis/curveReportAnalysis";
import { createCurveReportSnapshot, MAX_CURVE_REPORT_SNAPSHOTS } from "../curveAnalysis/curveReportSnapshot";
import { curveReportPublicationHtml } from "../curveAnalysis/curveReportPublication";
import { reportEscape } from "../curveAnalysis/curveReportChart";
import { curveReportNumber as n } from "../curveAnalysis/curveReport";
const download = (name: string, text: string) => { const url = URL.createObjectURL(new Blob([text], { type: "text/html;charset=utf-8" })), a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
export function CurveSceneReports({ workspace, onChange }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
}) {
    const [scope, setScope] = useState("selected"), [name, setName] = useState("Curve scene study"), [studyId, setStudyId] = useState(""), [reliability, setReliability] = useState(true), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
    const scene = workspace.scene, study = workspace.sceneStudies.find(s => s.id === studyId) ?? workspace.sceneStudies.at(-1), entries = scene.entries.filter(e => scope === "all" || scope === "visible" && e.visible || scope === "selected" && scene.selectedIds.includes(e.id));
    const rows = study?.rows.map(row => ({ row, report: workspace.reportSnapshots.find(s => s.id === row.reportId) })) ?? [];
    const generate = () => {
        setBusy(true);
        setNotice("");
        setTimeout(() => {
            try {
                if (!entries.length)
                    throw new Error("Choose at least one source Curve in the scene.");
                if (entries.length + workspace.reportSnapshots.length > MAX_CURVE_REPORT_SNAPSHOTS)
                    throw new Error("A scene study retains one complete snapshot per source. Export or remove older snapshots before exceeding 12 reports.");
                if (workspace.sceneStudies.length >= 12)
                    throw new Error("Export or remove an older scene study before adding more than 12 studies.");
                const reports = entries.map(e => {
                    const curve = curveFromSceneDefinition(e.definition), settings = { ...DEFAULT_REPORT_SETTINGS, tolerance: e.definition.sampling.tolerance ?? .001 }, analysis = analyzeCurveReport(e.definition, curve, settings, (e.definition.source.points ?? []).map(p => ({ x: p[0], y: p[1], z: p[2] ?? 0 })));
                    return createCurveReportSnapshot({ id: crypto.randomUUID(), name: `${name}: ${e.name}`.slice(0,160), createdAt: Date.now(), definition: e.definition, analysis, results: [],workflows:workspace.sceneEvidence.filter(w=>w.sources.some(s=>s.id===e.id)),
                        reliability: reliability && curve.kind !== "polyline" ? curveReportReliability(e.definition, curve, settings) : null, viewerImage: null, publication: { title: `${name} — ${e.name}`, author: "", notes: `Group: ${e.group || "none"}. Visible: ${e.visible}. Locked: ${e.locked}. Lineage: ${sceneOriginStatus(e, scene)}.`, landscape: false } });
                });
                const saved = { id: crypto.randomUUID(), name: name.trim() || "Curve scene study", createdAt: Date.now(), evidence:JSON.parse(JSON.stringify(workspace.sceneEvidence.filter(w=>!w.sources.length||w.sources.some(s=>entries.some(e=>e.id===s.id))))), findings: JSON.parse(JSON.stringify(workspace.sceneFindings.filter(f => f.sources.every(s => entries.some(e => e.id === s.id))))), rows: entries.map((e, i) => ({ id: e.id, name: e.name, group: e.group, visible: e.visible, locked: e.locked, reportId: reports[i].id, origin: e.origin ? JSON.stringify(e.origin) : "source" })) };
                onChange({ ...workspace, reportSnapshots: [...workspace.reportSnapshots, ...reports], sceneStudies: [...workspace.sceneStudies, saved] });
                setStudyId(saved.id);
                setNotice(`Retained ${reports.length} complete reports in the project-owned scene study.`);
            }
            catch (error) {
                setNotice(String(error));
            }
            finally {
                setBusy(false);
            }
        }, 0);
    };
    const html = () => {
        if (!study)
            throw new Error("Generate a scene study first.");
        const documents = rows.filter(r => r.report).map(r => curveReportPublicationHtml(r.report!));
        const head = (documents[0]?.split("<body>")[0] ?? '<!doctype html><html><head><meta charset="utf-8"></head>').replace(/<title>.*?<\/title>/, `<title>${reportEscape(study.name)}</title>`);
        const inventory = `<header><h1>${reportEscape(study.name)}</h1><p>${rows.length} sources · ${new Date(study.createdAt).toISOString()}</p></header><h2>Scene inventory and provenance</h2><table><thead><tr><th>Curve</th><th>Group</th><th>Visible / locked</th><th>Revision / availability</th></tr></thead><tbody>${rows.map(({ row, report }) => `<tr><td>${reportEscape(row.name)}</td><td>${reportEscape(row.group)}</td><td>${row.visible} / ${row.locked}</td><td>${report ? report.definition.identity.curveRevision : "retained report unavailable"}</td></tr>`).join("")}</tbody></table><p>Each curve retains its own units, domain and method. Lengths in different units are not summed or silently converted.</p>`;
        const lineage = `<h2>Recorded source recipes</h2>${rows.map(({ row }) => `<h3>${reportEscape(row.name)}</h3><p style="overflow-wrap:anywhere">${reportEscape(row.origin)}</p>`).join("")}`;
        const findings = (study.findings ?? []).map(f => `<h3>Sampled intersection findings</h3><p>${reportEscape(f.method)}</p><p>Tolerance: ${f.tolerance}. Sources: ${f.sources.map(s => `${reportEscape(s.id)} r${s.revision}`).join(" + ")}. ${f.sources.some(s => !rows.some(r => r.row.id === s.id && r.report?.definition.identity.curveRevision === s.revision)) ? "Historical source generation; this finding does not match every report revision." : "Source revisions match this study."}</p><table><thead><tr><th>t A</th><th>t B</th><th>x</th><th>y</th></tr></thead><tbody>${f.points.map(p => `<tr><td>${n(p.tA)}</td><td>${n(p.tB)}</td><td>${n(p.x)}</td><td>${n(p.y)}</td></tr>`).join("")}</tbody></table>`).join("");
        return `${head}<body>${inventory}${lineage}${findings}${(study.evidence??[]).filter(e=>!e.sources.length).map(workflowEvidenceHtml).join("")}${documents.map(d => `<section style="break-before:page">${d.split("<body>")[1].split("</body>")[0]}</section>`).join("")}</body></html>`;
    };
    const pdf = async () => { try {
        setBusy(true);
        if (!window.curveReportPdf)
            throw new Error("Direct PDF export requires the desktop host; the scene HTML can be printed in a browser.");
        const result = await window.curveReportPdf.render(html(), true);
        setNotice(result.cancelled ? "PDF save cancelled." : "Scene study PDF saved.");
    }
    catch (error) {
        setNotice(String(error));
    }
    finally {
        setBusy(false);
    } };
    return <section className="curve-report-studio" data-testid="curve-scene-reports"><h3>Project Curve scene reports</h3>
    <div className="curve-report-metrics"><div><strong>{scene.entries.length}</strong><span>Curve sources</span></div><div><strong>{scene.entries.filter(e => e.visible).length}</strong><span>Visible</span></div><div><strong>{scene.entries.filter(e => e.locked).length}</strong><span>Locked</span></div><div><strong>{new Set(scene.entries.map(e => e.group).filter(Boolean)).size}</strong><span>Groups</span></div></div>
    <p>{workspace.savedProbes.length} pinned probes · {workspace.annotations.length} annotations · {Object.keys(workspace.meshStates).length} retained CurveMesh states · {scene.entries.filter(e => e.origin).length} derived recipes · {workspace.reportSnapshots.length} complete reports.</p>
    <label>Study name<input aria-label="Curve scene study name" maxLength={160} value={name} onChange={e => setName(e.target.value)}/></label>
    <label>Sources<select aria-label="Curve scene report scope" value={scope} onChange={e => setScope(e.target.value)}><option value="selected">Selected curves</option><option value="visible">Visible curves</option><option value="all">All curves</option></select></label>
    <label><input type="checkbox" checked={reliability} onChange={e => setReliability(e.target.checked)}/>Include convergence and tolerance studies where supported</label>
    <button disabled={busy} onClick={generate}>{busy ? "Computing scene reports…" : "Generate scene study"}</button>
    {notice && <p role="status">{notice}</p>}
    <label>Saved study<select aria-label="Saved Curve scene study" value={study?.id ?? ""} onChange={e => setStudyId(e.target.value)}><option value="">Select study</option>{workspace.sceneStudies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {study && <><h4>{study.name}</h4><div className="curve-report-table-scroll"><table data-testid="curve-scene-study-table"><thead><tr><th>Curve / group</th><th>Revision / state</th><th>Length / unit</th><th>Curvature min / max</th><th>Frames / warnings</th></tr></thead><tbody>{rows.map(({ row, report }) => <tr key={row.id}><th>{row.name}<small>{row.group || "No group"}</small></th><td>{report?.definition.identity.curveRevision ?? "—"} · {scene.entries.find(e => e.id === row.id)?.definition.fingerprint === report?.definition.fingerprint ? "matches source" : "historical or missing source"}</td><td>{n(report?.analysis.length)} {report?.definition.units.position}<small>{((report?.analysis.lengthCoverage ?? 0) * 100).toFixed(1)}% coverage</small></td><td>{n(report?.analysis.distributions.find(d => d.quantity === "curvature")?.min)} / {n(report?.analysis.distributions.find(d => d.quantity === "curvature")?.max)}</td><td>{report?.analysis.frames.frenet ?? 0} Frenet · {report?.analysis.frames.bishop ?? 0} Bishop · {report?.analysis.warnings.length ?? 0} warnings</td></tr>)}</tbody></table></div>
      <div className="curve-report-studio-controls"><button disabled={busy} onClick={() => { try {
            download("curve-scene-study.html", html());
        }
        catch (e) {
            setNotice(String(e));
        } }}>Export scene HTML</button><button disabled={busy} onClick={() => void pdf()}>Export scene PDF</button><button onClick={() => { onChange({ ...workspace, sceneStudies: workspace.sceneStudies.filter(s => s.id !== study.id) }); setStudyId(""); }}>Remove study reference</button></div><p>Each complete report includes retained geometry, measurements, charts, diagnostics, methods and source provenance. Select it in the report source chooser to inspect the full evidence.</p></>}
    <CurveSceneEvidence workspace={workspace} onChange={onChange}/>
    <h4>Multi-source findings</h4>{workspace.sceneFindings.map(f => <article key={f.id}><strong>{f.points.length} crossing candidates</strong><p>{f.method}</p><p>{f.sources.map(s => `${scene.entries.find(e => e.id === s.id)?.name ?? s.id} r${s.revision}`).join(" + ")}</p>{f.sources.some(s => scene.entries.find(e => e.id === s.id)?.definition.identity.curveRevision !== s.revision) && <p>Historical finding: a source changed or is missing.</p>}<details><summary>Recorded intersection parameters</summary><pre>{JSON.stringify(f.points, null, 2)}</pre></details></article>)}
  </section>;
}
