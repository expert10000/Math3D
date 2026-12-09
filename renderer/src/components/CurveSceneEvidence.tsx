import { useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { workflowEvidenceHtml, workflowEvidenceCsv, type CurveWorkflowEvidence } from "../curveAnalysis/curveWorkflowEvidence";
import { reportEscape as h } from "../curveAnalysis/curveReportChart";
import { downloadCurveText } from "./CurveSceneExchange";
export const curveWorkflowDocument = (e: CurveWorkflowEvidence) => `<!doctype html><html><head><meta charset="utf-8"><title>${h(e.label)}</title><style>@page{size:A4;margin:16mm 13mm}body{font:11px/1.5 Arial,sans-serif;color:#20354c;max-width:1000px;margin:auto}h1,h2,h3,h4{break-after:avoid;overflow-wrap:anywhere}h2{border-bottom:2px solid #087c87;padding-bottom:8px}table{width:100%;border-collapse:collapse;font-size:9px}thead{display:table-header-group}td,th{padding:6px;border-bottom:1px solid #d5e4e9;text-align:left;overflow-wrap:anywhere}th{background:#edf5f7}tr,figure{break-inside:avoid}svg{width:100%;max-height:270px}p,li{overflow-wrap:anywhere}figure{margin:12px 0}</style></head><body><h1>Math3D Curve workflow evidence</h1>${workflowEvidenceHtml(e)}<p>Complete source definitions and all rows are retained in the JSON export. Numerical evidence is scoped to the recorded generations and settings.</p></body></html>`;
export function CurveSceneEvidence({ workspace, onChange }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
}) {
    const [id, setId] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), evidence = workspace.sceneEvidence.find(e => e.id === id) ?? workspace.sceneEvidence.at(-1);
    return <section className="curve-scene-tool" data-testid="curve-scene-workflow-evidence"><h4>Retained workflow evidence</h4><p>{workspace.sceneEvidence.length} / 64 studies. Reports retain the source generations, settings, numerical rows, plots and limitations for each operation.</p>
    <label>Workflow study<select aria-label="Retained Curve workflow" value={evidence?.id ?? ""} onChange={e => setId(e.target.value)}><option value="">Choose a study</option>{workspace.sceneEvidence.map((e, index) => <option key={e.id} value={e.id}>{index + 1}. {e.label}</option>)}</select></label>
    {evidence && <><p>{evidence.sources.some(s => workspace.scene.entries.find(e => e.id === s.id)?.definition.fingerprint !== s.fingerprint) ? "Contains archived or missing source generations. Retained values remain readable." : "Recorded source generations match the scene."}</p>
      <div className="curve-scene-actions"><button onClick={() => downloadCurveText("curve-workflow.json", JSON.stringify(evidence, null, 2), "application/json")}>Export workflow JSON</button><button onClick={() => downloadCurveText("curve-workflow.csv", workflowEvidenceCsv(evidence), "text/csv")}>Export workflow CSV</button><button onClick={() => downloadCurveText("curve-workflow.html", curveWorkflowDocument(evidence), "text/html")}>Export workflow HTML</button>
        <button disabled={busy} onClick={async () => { try {
            setBusy(true);
            if (!window.curveReportPdf)
                throw new Error("PDF export requires the desktop host; HTML can be printed in a browser.");
            const result = await window.curveReportPdf.render(curveWorkflowDocument(evidence), true);
            setNotice(result.cancelled ? "PDF save cancelled." : "Workflow PDF saved.");
        }
        catch (e) {
            setNotice(String(e));
        }
        finally {
            setBusy(false);
        } }}>Export workflow PDF</button>
        <button onClick={() => { onChange({ ...workspace, sceneEvidence: workspace.sceneEvidence.filter(e => e.id !== evidence.id) }); setId(""); setNotice("Removed the live journal entry. Existing report snapshots and studies retain their frozen copies."); }}>Remove workflow journal entry</button></div>
      <div className="curve-workflow-preview" dangerouslySetInnerHTML={{ __html: workflowEvidenceHtml(evidence) }}/></>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
