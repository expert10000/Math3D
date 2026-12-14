import { CurveSceneEvidence } from "./CurveSceneEvidence";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curveSceneStudyKey, retainCurveSceneStudy, startCurveSceneStudy, type CurveSceneStudyHandle, type CurveSceneStudyOptions } from "../curveAnalysis/curveSceneStudy";
import { useCurvePublication,CurvePublicationStatus,downloadCurvePublication } from "./useCurvePublication";
import type { CurvePublicationInput } from "../curveAnalysis/curvePublicationProtocol";
import { curveReportNumber as n } from "../curveAnalysis/curveReport";

export function CurveSceneReports({ workspace, onChange }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
}) {
    const [scope, setScope] = useState<CurveSceneStudyOptions["scope"]>("selected"), [name, setName] = useState("Curve scene study"), [studyId, setStudyId] = useState(""), [reliability, setReliability] = useState(true), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
    const [pdfBusy,setPdfBusy]=useState(false),[jobState,setJobState]=useState("idle"),[progress,setProgress]=useState("");
    const latest=useRef({workspace,onChange});latest.current={workspace,onChange};
    const options={scope,name,reliability},key=useMemo(()=>curveSceneStudyKey(workspace,{scope,name,reliability}),[workspace.scene,scope,name,reliability]),keyRef=useRef(key);keyRef.current=key;
    const active=useRef<CurveSceneStudyHandle|null>(null),generation=useRef(0),mounted=useRef(true);
    useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;active.current?.cancel();};},[]);
    useEffect(()=>{active.current?.cancel("stale");},[key]);
    const scene = workspace.scene, study = workspace.sceneStudies.find(s => s.id === studyId) ?? workspace.sceneStudies.at(-1);
    const rows = study?.rows.map(row => ({ row, report: workspace.reportSnapshots.find(s => s.id === row.reportId) })) ?? [];
    const publicationInput=useMemo<CurvePublicationInput|null>(()=>study?{kind:"scene",study,reports:workspace.reportSnapshots.filter(report=>study.rows.some(row=>row.reportId===report.id))}:null,[study,workspace.reportSnapshots]);
    const publicationJob=useCurvePublication(publicationInput);
    const exportHtml=async()=>{if(!publicationInput)return;const text=await publicationJob.run(publicationInput,"html");if(text!==null)downloadCurvePublication("curve-scene-study.html",text,"text/html;charset=utf-8");};
    const generate = () => {
        active.current?.cancel();const token=++generation.current,submittedKey=key;
        setBusy(true);setJobState("running");setProgress("Preparing scene sources");setNotice("");
        try {
            const handle=startCurveSceneStudy(workspace,options,{currentWorkspace:()=>latest.current.workspace,onProgress:(fraction,phase)=>{
                if(mounted.current&&generation.current===token)setProgress(`${Math.round(fraction*100)}% · ${phase}`);
            }});active.current=handle;
            void handle.promise.then(outcome=>{
                if(!mounted.current||generation.current!==token)return;
                try{
                    if(outcome.state!=="ready"){setJobState(outcome.state);setNotice(outcome.message);return;}
                    if(keyRef.current!==submittedKey){setJobState("stale");setNotice("Scene sources or study settings changed; the old study was discarded.");return;}
                    const current=latest.current;
                    current.onChange(retainCurveSceneStudy(current.workspace,outcome));setStudyId(outcome.study.id);setJobState("ready");
                    setNotice(`Retained ${outcome.reports.length} complete reports in the project-owned scene study.`);
                }catch(error){setJobState("failed");setNotice(String(error));}
                finally{active.current=null;setBusy(false);setProgress("");}
            });
        }catch(error){setBusy(false);setJobState("failed");setNotice(String(error));}
    };
    const pdf = async () => { const key=publicationJob.key;try {
        setPdfBusy(true);
        if (!window.curveReportPdf)
            throw new Error("Direct PDF export requires the desktop host; the scene HTML can be printed in a browser.");
        if(!publicationInput)return;
        const html=await publicationJob.run(publicationInput,"pdf");if(html===null||!publicationJob.isCurrent(key))return;
        const result = await window.curveReportPdf.render(html, true);
        if(!publicationJob.isCurrent(key))return;
        setNotice(result.cancelled ? "PDF save cancelled." : "Scene study PDF saved.");
    }
    catch (error) {
        if(publicationJob.isCurrent(key))setNotice(String(error));
    }
    finally {
        if(mounted.current)setPdfBusy(false);
    } };
    return <section className="curve-report-studio" data-testid="curve-scene-reports"><h3>Project Curve scene reports</h3>
    <div className="curve-report-metrics"><div><strong>{scene.entries.length}</strong><span>Curve sources</span></div><div><strong>{scene.entries.filter(e => e.visible).length}</strong><span>Visible</span></div><div><strong>{scene.entries.filter(e => e.locked).length}</strong><span>Locked</span></div><div><strong>{new Set(scene.entries.map(e => e.group).filter(Boolean)).size}</strong><span>Groups</span></div></div>
    <p>{workspace.savedProbes.length} pinned probes · {workspace.annotations.length} annotations · {Object.keys(workspace.meshStates).length} retained CurveMesh states · {scene.entries.filter(e => e.origin).length} derived recipes · {workspace.reportSnapshots.length} complete reports.</p>
    <label>Study name<input aria-label="Curve scene study name" maxLength={160} value={name} onChange={e => setName(e.target.value)}/></label>
    <label>Sources<select aria-label="Curve scene report scope" value={scope} onChange={e => setScope(e.target.value as CurveSceneStudyOptions["scope"])}><option value="selected">Selected curves</option><option value="visible">Visible curves</option><option value="all">All curves</option></select></label>
    <label><input type="checkbox" checked={reliability} onChange={e => setReliability(e.target.checked)}/>Include convergence and tolerance studies where supported</label>
    <button disabled={busy||pdfBusy} onClick={generate}>{busy ? "Computing scene reports…" : "Generate scene study"}</button>
    {busy&&<button data-testid="curve-scene-study-cancel" onClick={()=>active.current?.cancel()}>Cancel scene study</button>}
    <p data-testid="curve-scene-study-state" data-state={jobState} aria-live="polite">Background scene study: {jobState}{progress?` · ${progress}`:""}</p>
    <CurvePublicationStatus job={publicationJob} testId="curve-scene-publication-status"/>
    {notice && <p role="status">{notice}</p>}
    <label>Saved study<select aria-label="Saved Curve scene study" value={study?.id ?? ""} onChange={e => {active.current?.cancel();setStudyId(e.target.value);}}><option value="">Select study</option>{workspace.sceneStudies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {study && <><h4>{study.name}</h4><div className="curve-report-table-scroll"><table data-testid="curve-scene-study-table"><thead><tr><th>Curve / group</th><th>Revision / state</th><th>Length / unit</th><th>Curvature min / max</th><th>Frames / warnings</th></tr></thead><tbody>{rows.map(({ row, report }) => <tr key={row.id}><th>{row.name}<small>{row.group || "No group"}</small></th><td>{report?.definition.identity.curveRevision ?? "—"} · {scene.entries.find(e => e.id === row.id)?.definition.fingerprint === report?.definition.fingerprint ? "matches source" : "historical or missing source"}</td><td>{n(report?.analysis.length)} {report?.definition.units.position}<small>{report?.analysis.joinGap?.message ?? `${((report?.analysis.lengthCoverage ?? 0) * 100).toFixed(1)}% coverage`}</small></td><td>{n(report?.analysis.distributions.find(d => d.quantity === "curvature")?.min)} / {n(report?.analysis.distributions.find(d => d.quantity === "curvature")?.max)}</td><td>{report?.analysis.frames.frenet ?? 0} Frenet · {report?.analysis.frames.bishop ?? 0} Bishop · {report?.analysis.warnings.length ?? 0} warnings</td></tr>)}</tbody></table></div>
      <div className="curve-report-studio-controls"><button disabled={busy||pdfBusy||publicationJob.busy} onClick={()=>void exportHtml()}>Export scene HTML</button><button disabled={busy||pdfBusy||publicationJob.busy} onClick={() => void pdf()}>Export scene PDF</button><button onClick={() => { onChange({ ...workspace, sceneStudies: workspace.sceneStudies.filter(s => s.id !== study.id) }); setStudyId(""); }}>Remove study reference</button></div><p>Each complete report includes retained geometry, measurements, charts, diagnostics, methods and source provenance. Select it in the report source chooser to inspect the full evidence.</p></>}
    <CurveSceneEvidence workspace={workspace} onChange={onChange}/>
    <h4>Multi-source findings</h4>{workspace.sceneFindings.map(f => <article key={f.id}><strong>{f.points.length} crossing candidates</strong><p>{f.method}</p><p>{f.sources.map(s => `${scene.entries.find(e => e.id === s.id)?.name ?? s.id} r${s.revision}`).join(" + ")}</p>{f.sources.some(s => scene.entries.find(e => e.id === s.id)?.definition.identity.curveRevision !== s.revision) && <p>Historical finding: a source changed or is missing.</p>}<details><summary>Recorded intersection parameters</summary><pre>{JSON.stringify(f.points, null, 2)}</pre></details></article>)}
  </section>;
}
