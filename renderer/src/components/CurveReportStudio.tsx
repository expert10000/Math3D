import { createBrowserCurveReportCoordinator, type CurveReportJobHandle } from "../curveAnalysis/curveReportCoordinator";
import { captureCurveReportSource } from "../curveAnalysis/curveReportSource";
import type { CurveReportOperation } from "../curveAnalysis/curveReportExecution";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AnyCurve } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { DEFAULT_REPORT_SETTINGS, reportSettings,
  type ReportSettings, type ReportQuantity, type ReportVector } from "../curveAnalysis/curveReportAnalysis";
import { compareCurveReportSnapshots, createCurveReportSnapshot, parseCurveReportSnapshot, MAX_CURVE_REPORT_SNAPSHOTS,
  type CurveReportSnapshot, type CurvePublication } from "../curveAnalysis/curveReportSnapshot";
import { curveReportComparisonSvg } from "../curveAnalysis/curveReportPublication";
import type { CurvePublicationSnapshot } from "../curveAnalysis/curvePublicationProtocol";
import { useCurvePublication,CurvePublicationStatus,downloadCurvePublication } from "./useCurvePublication";
import { curveReportSourceSvg, type ReportChartAxis } from "../curveAnalysis/curveReportChart";
import { curveReportNumber as n, type CurveReportEntry } from "../curveAnalysis/curveReport";
import { CurveReportEvidenceChart } from "./CurveReportEvidenceChart";

type Props = { tab: string; definition: CanonicalCurveDefinition; curve?: AnyCurve | null; polyline?: readonly ReportVector[];
  entries: CurveReportEntry[]; workspace: CurveAnalysisWorkspaceDocument; onWorkspaceChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
  activeParameter?: number; onProbe?: (u: number) => void; onCaptureViewport?: () => string | null; onPublicationChange: (report: CurvePublicationSnapshot | null) => void;
  onDefinitionChange: (definition: CanonicalCurveDefinition | null) => void };
const image = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
export function CurveReportStudio({ tab, definition, curve, polyline=[], entries, workspace, onWorkspaceChange,
  activeParameter, onProbe, onCaptureViewport, onPublicationChange, onDefinitionChange }: Props) {
  const active=["overview","analysis","charts","snapshots","compare","reliability","publication"].includes(tab);
  const [settings,setSettings]=useState<ReportSettings>({...DEFAULT_REPORT_SETTINGS,tolerance:definition.sampling.tolerance??.001});
  const [live,setLive]=useState<CurveReportSnapshot|null>(null),[selectedId,setSelectedId]=useState("");
  const [name,setName]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[pdfBusy,setPdfBusy]=useState(false),[pdfUrl,setPdfUrl]=useState("");
  const [publication,setPublication]=useState<CurvePublication>({title:"",author:"",notes:"",landscape:false});
  const [quantity,setQuantity]=useState<ReportQuantity>("curvature"),[axis,setAxis]=useState<ReportChartAxis>("parameter"),[extrema,setExtrema]=useState(true),[probe,setProbe]=useState(0);
  const [beforeId,setBeforeId]=useState(""),[afterId,setAfterId]=useState("live");
  const snapshots=workspace.reportSnapshots??[],selected=snapshots.find(s=>s.id===selectedId);
  const source=selected??live, sourceCurrent=source?.definition.fingerprint===definition.fingerprint;
  const chartAxis = source?.analysis.joinGap ? "parameter" : axis;
  const before=snapshots.find(s=>s.id===beforeId),after=afterId==="live"?live:snapshots.find(s=>s.id===afterId);
  const pairComparison=useMemo(()=>before&&after?compareCurveReportSnapshots(before,after):null,[before,after]);
  const comparison=pairComparison??selected?.comparison??null;
  const report=useMemo(()=>source?({ ...source, results:selected?source.results:entries,
    publication:{...publication,chartAxis,chartQuantity:quantity,extrema,probeIndex:probe},comparison:comparison??source.comparison??null }):null,
    [source,selected,entries,publication,chartAxis,quantity,extrema,probe,comparison]);
  const publicationScope=useMemo(()=>({report,snapshots,active,fingerprint:definition.fingerprint}),[report,snapshots,active,definition.fingerprint]),publicationJob=useCurvePublication(publicationScope);
  const sourceRef=useRef(definition.fingerprint);sourceRef.current=definition.fingerprint;
  const lastActiveParameter=useRef(activeParameter);
  const mounted=useRef(true),generation=useRef(0);
  const latest=useRef({entries,workspace,publication,activeParameter,onCaptureViewport});
  latest.current={entries,workspace,publication,activeParameter,onCaptureViewport};
  const coordinator=useRef<ReturnType<typeof createBrowserCurveReportCoordinator>|null>(null);
  if(!coordinator.current)coordinator.current=createBrowserCurveReportCoordinator(()=>sourceRef.current);
  const activeJob=useRef<CurveReportJobHandle|null>(null);
  const [jobState,setJobState]=useState("idle"),[jobProgress,setJobProgress]=useState("");
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;coordinator.current?.dispose();};},[]);
  useEffect(()=>()=>{if(pdfUrl)URL.revokeObjectURL(pdfUrl);},[pdfUrl]);
  useEffect(()=>{onPublicationChange(report);setPdfUrl("");},[report,onPublicationChange]);
  useEffect(()=>{onDefinitionChange(source?.definition??null);},[source?.definition,onDefinitionChange]);
  useEffect(()=>{
    const changed=activeParameter!==lastActiveParameter.current;lastActiveParameter.current=activeParameter;
    if(!changed)return;
    if(activeParameter==null||!sourceCurrent||!source?.analysis.samples.length)return;
    const rows=source.analysis.samples;
    setProbe(rows.reduce((best,row,index)=>Math.abs(row.u-activeParameter)<Math.abs(rows[best].u-activeParameter)?index:best,0));
  },[activeParameter,sourceCurrent,source?.analysis]);
  const cancelComputation=()=>{
    generation.current++;activeJob.current?.cancel();activeJob.current=null;
    setBusy(false);setJobState("cancelled");setJobProgress("");setNotice("Report computation cancelled. The previous report is retained.");
  };
  const runComputation=(operation:CurveReportOperation)=>{
    const token=++generation.current,fingerprint=definition.fingerprint;
    activeJob.current?.cancel();activeJob.current=null;
    const liveAtSubmission=live;
    setBusy(true);setJobState("running");setJobProgress("Preparing background report");setNotice("");
    try{
      const source=captureCurveReportSource(curve??null,polyline);
      const handle=coordinator.current!.submit({operation,fingerprint,definition,source,
        settings:operation==="reliability"&&liveAtSubmission?liveAtSubmission.analysis.settings:settings},
        {onProgress:progress=>{if(mounted.current&&generation.current===token&&sourceRef.current===fingerprint)setJobProgress(progress.phase);}});
      activeJob.current=handle;
      void handle.promise.then(outcome=>{
        if(!mounted.current||generation.current!==token||sourceRef.current!==fingerprint)return;
        try{
          if(outcome.state!=="ready"){setJobState(outcome.state);setNotice(outcome.message);return;}
          const current=latest.current;
          if(outcome.operation==="analysis"){
            const analysis=outcome.analysis;
            const next=createCurveReportSnapshot({id:crypto.randomUUID(),name:`${definition.identity.label} report`.slice(0,160),createdAt:Date.now(),definition,analysis,
              results:current.entries,workflows:current.workspace.sceneEvidence.filter(w=>w.sources.some(s=>s.id===definition.identity.curveId)),
              reliability:null,viewerImage:current.onCaptureViewport?.()??null,publication:current.publication});
            setLive(next);setSelectedId("");
            const parameter=current.activeParameter;
            setProbe(parameter==null||!analysis.samples.length?0:analysis.samples.reduce((best,row,index)=>
              Math.abs(row.u-parameter)<Math.abs(analysis.samples[best].u-parameter)?index:best,0));
            setNotice(`Comprehensive report generated in a background worker (${outcome.runtimeMs.toFixed(0)} ms). Save a snapshot to retain measurements and figures.`);
          }else if(liveAtSubmission){
            setLive(createCurveReportSnapshot({...liveAtSubmission,reliability:outcome.reliability}));setSelectedId("");
            setNotice(`Convergence and tolerance studies recorded in a background worker (${outcome.runtimeMs.toFixed(0)} ms).`);
          }
          setJobState("ready");
        }catch(error){setJobState("failed");setNotice(String(error));}
        finally{if(mounted.current&&generation.current===token){activeJob.current=null;setBusy(false);setJobProgress("");}}
      });
    }catch(error){setBusy(false);setJobState("failed");setJobProgress("");setNotice(String(error));}
  };
  const generate=()=>runComputation("analysis");
  useEffect(()=>{
    if(active&&(curve!==undefined||polyline.length)&&(!live||live.definition.fingerprint!==definition.fingerprint))generate();
    else if(!active)setBusy(false);
    return()=>{generation.current++;activeJob.current?.cancel();activeJob.current=null;};
    // The fingerprint excludes the transient probe; moving a linked probe must not recompute the report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[definition.fingerprint,active]);
  const choose=(id:string)=>{
    if(activeJob.current)cancelComputation();
    setSelectedId(id);setPdfUrl("");setNotice("");
    const snapshot=snapshots.find(s=>s.id===id)??live;
    if(snapshot){setPublication(snapshot.publication);setAxis(snapshot.publication.chartAxis??"parameter");setQuantity(snapshot.publication.chartQuantity??"curvature");
      setExtrema(snapshot.publication.extrema??true);setProbe(snapshot.publication.probeIndex??0);
      if(snapshot.definition.fingerprint===definition.fingerprint)onProbe?.(snapshot.analysis.samples[snapshot.publication.probeIndex??0]?.u??0);}
  };
  const save=()=>{
    try{
      if(!report)throw new Error("Generate a report first.");
      if(snapshots.length>=MAX_CURVE_REPORT_SNAPSHOTS)throw new Error(`Export or delete a snapshot before saving more than ${MAX_CURVE_REPORT_SNAPSHOTS} reports.`);
      const snapshot=createCurveReportSnapshot({...report,id:crypto.randomUUID(),name:(name.trim()||`${report.definition.identity.label} · ${new Date().toLocaleString()}`).slice(0,160),createdAt:Date.now()});
      onWorkspaceChange({...workspace,reportSnapshots:[...snapshots,snapshot]});setSelectedId(snapshot.id);setName("");
      setNotice("Complete snapshot saved: source definition, settings, samples, frames, measurements, figures, and any recorded studies.");
    }catch(error){setNotice(String(error));}
  };
  const importSnapshot=async(file:File|undefined)=>{
    try{if(!file)return;if(file.size>2*1024*1024)throw new Error("Snapshot exceeds 2 MiB.");
      const snapshot=parseCurveReportSnapshot(JSON.parse(await file.text()));
      const current=latest.current.workspace,retained=current.reportSnapshots??[];
      if(retained.some(s=>s.id===snapshot.id)){choose(snapshot.id);setNotice("This snapshot is already saved.");return;}
      if(retained.length>=MAX_CURVE_REPORT_SNAPSHOTS)throw new Error("Export or delete a snapshot before importing another.");
      if(activeJob.current)cancelComputation();
      onWorkspaceChange({...current,reportSnapshots:[...retained,snapshot]});setSelectedId(snapshot.id);setPublication(snapshot.publication);setNotice("Snapshot imported and checksum verified.");
    }catch(error){setNotice(String(error));}
  };
  const study=()=>{
    if(!live||!curve||curve.kind==="polyline"||live.definition.fingerprint!==definition.fingerprint)return;
    runComputation("reliability");
  };
  const exportPublication=async(format:"json"|"csv"|"html")=>{
    if(!report)return;setNotice("");const text=await publicationJob.run({kind:"snapshot",snapshot:report},format);
    if(text!==null)downloadCurvePublication(`curve-report-${report.definition.identity.curveId.replace(/[^\w-]/g,"-")}.${format}`,text,
      format==="json"?"application/json":format==="csv"?"text/csv":"text/html");
  };
  const exportSnapshot=async(snapshot:CurveReportSnapshot)=>{const text=await publicationJob.run({kind:"snapshot",snapshot},"json");if(text!==null)downloadCurvePublication(`curve-snapshot-${snapshot.id}.json`,text,"application/json");};
  const renderPdf=async(saveFile:boolean)=>{
    if(!report)return;
    setPdfBusy(true);setNotice("");const key=publicationJob.key;
    try{if(!window.curveReportPdf)throw new Error("Direct PDF export requires Math3D desktop. Export publication HTML and use the browser's Print / Save as PDF.");
      const html=await publicationJob.run({kind:"snapshot",snapshot:report},"pdf");if(html===null||!publicationJob.isCurrent(key))return;
      const output=await window.curveReportPdf.render(html,saveFile);
      if(!publicationJob.isCurrent(key))return;
      if(!saveFile){setPdfUrl(URL.createObjectURL(new Blob([new Uint8Array(output.bytes)],{type:"application/pdf"})));setNotice("PDF preview rendered from this report's complete publication layout.");}
      else setNotice(output.cancelled?"PDF save cancelled.":"PDF saved.");
    }catch(error){if(publicationJob.isCurrent(key))setNotice(String(error));}finally{if(mounted.current)setPdfBusy(false);}
  };
  const selectProbe=(index:number)=>{setProbe(index);if(sourceCurrent&&report?.analysis.samples[index])onProbe?.(report.analysis.samples[index].u);};
  const a=report?.analysis;
  if(!active)return null;
  return <section className="curve-report-studio" data-testid="curve-report-studio">
    <div className="curve-report-studio-controls">
      <label>Report source <select aria-label="Curve report source" value={selectedId} onChange={event=>choose(event.target.value)}>
        <option value="">Live report</option>{snapshots.map(s=><option key={s.id} value={s.id}>{s.name} · r{s.definition.identity.curveRevision}</option>)}
      </select></label>
      <button type="button" disabled={busy||curve===undefined&&!polyline.length} onClick={generate}>{busy?"Computing…":"Generate comprehensive report"}</button>
    </div>
    {busy&&<button type="button" onClick={cancelComputation} data-testid="curve-report-cancel">Cancel report computation</button>}
    <div data-testid="curve-report-job-state" data-state={jobState} aria-live="polite">Background report: {jobState}{jobProgress?` · ${jobProgress}`:""}</div>
    <CurvePublicationStatus job={publicationJob} testId="curve-report-publication-status"/>
    {selected&&<p className="curve-report-basis" data-testid="curve-report-snapshot-status">Saved snapshot: {selected.name} · {selected.definition.identity.label} r{selected.definition.identity.curveRevision}.
      All retained values are readable without recomputation. {sourceCurrent?"The linked viewer matches this source.":"The linked viewer shows the active source; use the recorded illustration below for this snapshot."}</p>}
    {!selected&&live&&!sourceCurrent&&<p>Source changed. Generate a new report to describe the current revision.</p>}
    {notice&&<p role="status">{notice}</p>}
    {a?.joinGap&&<p className="curve-report-basis" data-testid="curve-report-join-gap">{a.joinGap.message}</p>}
    {tab==="snapshots"&&<>
      <h3>Complete saved snapshots</h3><div className="curve-report-studio-controls"><input aria-label="Curve snapshot name" placeholder="Snapshot name" maxLength={160} value={name} onChange={event=>setName(event.target.value)}/>
        <button type="button" disabled={!report||busy} onClick={save}>Save complete snapshot</button>
        <label className="curve-report-import">Import snapshot JSON<input aria-label="Import Curve snapshot" type="file" accept=".json,application/json" onChange={event=>{void importSnapshot(event.target.files?.[0]);event.target.value="";}}/></label></div>
      {!snapshots.length&&<p>No complete snapshots saved yet. Generate a report, name it, and save it here.</p>}
      {snapshots.map(s=><article key={s.id} data-testid="curve-report-saved-snapshot"><h4>{s.name}</h4><p>{s.definition.identity.label} · revision {s.definition.identity.curveRevision} · {new Date(s.createdAt).toLocaleString()}</p>
        <p>{s.analysis.samples.length} samples · length {n(s.analysis.length)} {s.definition.units.position} · {s.results.length} retained results</p>
        <div className="curve-report-studio-controls"><button type="button" onClick={()=>choose(s.id)}>Read snapshot</button>
          <button type="button" disabled={publicationJob.busy} onClick={()=>void exportSnapshot(s)}>Export snapshot JSON</button>
          <button type="button" onClick={()=>{onWorkspaceChange({...workspace,reportSnapshots:snapshots.filter(item=>item.id!==s.id)});if(selectedId===s.id)setSelectedId("");}}>Delete snapshot</button></div></article>)}
    </>}
    {(tab==="overview"||tab==="analysis")&&a&&<>
      <h3>Comprehensive curve analysis</h3><p>{a.method}</p>
      <div className="curve-report-table-scroll"><table data-testid="curve-report-comprehensive-measurements"><thead><tr><th>Quantity</th><th>Value</th><th>Scope</th></tr></thead><tbody>
        <tr><th>Length estimate</th><td>{n(a.length)} {report.definition.units.position}</td><td>{a.joinGap ? "Withheld at a stored join gap" : `${(a.lengthCoverage*100).toFixed(1)}% domain coverage`}</td></tr>
        <tr><th>Adjacent-chord length</th><td>{n(a.chordLength)}</td><td>{report.definition.units.position}</td></tr>
        <tr><th>Endpoint gap</th><td>{n(a.closure.gap)}</td><td>{report.definition.units.position}</td></tr>
        <tr><th>Closure / periodicity</th><td>{String(a.closure.declaredClosed)} / {String(a.closure.periodic)}</td><td>Source declarations</td></tr>
        <tr><th>Endpoint tangent angle</th><td>{n(a.closure.tangentAngle)}</td><td>rad</td></tr>
        <tr><th>Frenet / Bishop frames</th><td>{a.frames.frenet} / {a.frames.bishop}</td><td>{a.frames.fallback} Bishop fallbacks</td></tr>
        <tr><th>Singularity candidates</th><td>{a.singularities.length}</td><td>Invalid or near-zero speed samples</td></tr>
        <tr><th>Inflection candidates</th><td>{a.inflections.length}</td><td>Sampled signed-curvature changes</td></tr>
        <tr><th>Total turning / turning number</th><td>{n(a.totalTurningAngle)} / {n(a.turningNumber)}</td><td>Sampled planar estimate</td></tr>
      </tbody></table></div>
      <div className="curve-report-table-scroll"><table><thead><tr><th>Field</th><th>Min (t)</th><th>Mean</th><th>Max (t)</th><th>Valid</th></tr></thead><tbody>
        {a.distributions.map(f=><tr key={f.quantity}><th>{f.label}<small>{f.unit}</small></th><td>{n(f.min)} ({n(f.minAt)})</td><td>{n(f.mean)}</td><td>{n(f.max)} ({n(f.maxAt)})</td><td>{f.valid}/{f.total}</td></tr>)}
      </tbody></table></div><p>Extrema are sampled candidates; means are arithmetic sample means.</p>
      {tab==="analysis"&&<><h3>Continuity</h3><p>{a.continuity.basis}</p>{a.continuity.knots.map(k=><p key={k.t}>t = {n(k.t)} · multiplicity {k.multiplicity} · C^{k.order}</p>)}
        <p>{a.continuity.tangentJumpCandidates.length} large adjacent-tangent changes.</p><h3>Singularities and diagnostics</h3>
        {a.singularities.slice(0,64).map((s,i)=><p key={i}>t = {n(s.t)} · {s.kind}</p>)}{a.singularities.length>64&&<p>First 64 shown; all are retained in JSON.</p>}
        <ul>{a.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></>}
    </>}
    {tab==="charts"&&a&&<><h3>Interactive evidence</h3><div className="curve-report-studio-controls">
      <label>Field <select aria-label="Curve report chart field" value={quantity} onChange={event=>setQuantity(event.target.value as ReportQuantity)}>{a.distributions.map(f=><option value={f.quantity} key={f.quantity}>{f.label}</option>)}</select></label>
      <label>Axis <select aria-label="Curve report chart axis" value={chartAxis} onChange={event=>setAxis(event.target.value as ReportChartAxis)}><option value="parameter">Parameter</option><option value="arc-length" disabled={a.samples.some(s=>s.s===null)}>Arc length</option></select></label>
      <label><input type="checkbox" checked={extrema} onChange={event=>setExtrema(event.target.checked)}/>Highlight sampled extrema</label></div>
      <CurveReportEvidenceChart analysis={a} quantity={quantity} axis={chartAxis} extrema={extrema} selectedIndex={Math.min(probe,Math.max(0,a.samples.length-1))} onSelect={selectProbe}/>
      <p>{sourceCurrent?"Click the chart or move the sample slider to move the linked curve probe.":"Recorded probe only: the active source differs from this snapshot."}</p>
      <img className="curve-report-source-figure" alt="Recorded source curve" src={image(curveReportSourceSvg(a,report.definition.dimension))}/>
      {a.samples[probe]&&<details><summary>Probe moving frame</summary><pre>{JSON.stringify({tangent:a.samples[probe].tangent,normal:a.samples[probe].normal,binormal:a.samples[probe].binormal,bishopNormal:a.samples[probe].bishopNormal,bishopBinormal:a.samples[probe].bishopBinormal},null,2)}</pre></details>}
    </>}
    {tab==="compare"&&<><h3>Compare reports</h3><p>Compare saved revisions or settings with another snapshot or the live report.</p><div className="curve-report-studio-controls">
      <label>Before <select aria-label="Curve comparison before" value={beforeId} onChange={event=>setBeforeId(event.target.value)}><option value="">Select snapshot</option>{snapshots.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
      <label>After <select aria-label="Curve comparison after" value={afterId} onChange={event=>setAfterId(event.target.value)}><option value="live">Live report</option>{snapshots.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label></div>
      {comparison&&<div data-testid="curve-report-comparison"><p>{comparison.reason}</p>{comparison.compatible&&<>
        {before&&after?<p>Methods: {before.analysis.method} → {after.analysis.method}. Samples: {before.analysis.settings.samples} → {after.analysis.settings.samples}.</p>
          :<p>Retained comparison: {comparison.before} → {comparison.after}.</p>}
        <div className="curve-report-table-scroll"><table><thead><tr><th>Quantity</th><th>Before</th><th>After</th><th>Difference</th><th>Unit</th></tr></thead><tbody>{comparison.rows.map(r=><tr key={r.quantity}><th>{r.quantity}</th><td>{n(r.before)}</td><td>{n(r.after)}</td><td>{n(r.delta)}</td><td>{r.unit}</td></tr>)}</tbody></table></div>
        {comparison.series.map(s=><figure key={s.quantity}><img className="curve-report-source-figure" alt={`${s.quantity} aligned comparison`} src={image(curveReportComparisonSvg(comparison,s.quantity))}/><figcaption>{s.samples.length} aligned samples · RMS {n(s.rms)} · max |Δ| {n(s.maxAbsolute)}</figcaption></figure>)}
      </>}</div>}
    </>}
    {tab==="reliability"&&<><h3>Numerical reliability</h3><p>Run successive sample grids and geometric tolerance studies on the active source.</p>
      <button type="button" disabled={busy||!live||!!live.analysis.joinGap||!curve||curve.kind==="polyline"||live.definition.fingerprint!==definition.fingerprint} onClick={study}>Run convergence and tolerance study</button>
      {a?.joinGap&&<p>Length reliability is unavailable across the stored join.</p>}
      {!a?.joinGap&&report?.reliability&&<div data-testid="curve-report-reliability"><h4>Successive sample grids</h4><table><thead><tr><th>Samples</th><th>Length estimate</th><th>Difference</th><th>Coverage</th></tr></thead><tbody>{report.reliability.convergence.map((r,i)=><tr key={i}><td>{r.samples}</td><td>{n(r.length)}</td><td>{n(r.delta)}</td><td>{(r.coverage*100).toFixed(1)}%</td></tr>)}</tbody></table>
        <h4>Geometric tolerance sensitivity</h4><table><thead><tr><th>Tolerance</th><th>Samples</th><th>Chord length</th><th>Valid</th></tr></thead><tbody>{report.reliability.tolerance.map((r,i)=><tr key={i}><td>{n(r.tolerance)}</td><td>{r.samples}</td><td>{n(r.length)}</td><td>{r.valid}</td></tr>)}</tbody></table>
        <p>{report.reliability.note}</p><ul>{report.reliability.tolerance.flatMap((r,i)=>r.warnings.map((w,j)=><li key={`${i}:${j}`}>{w}</li>))}</ul></div>}
    </>}
    {(tab==="analysis"||tab==="publication")&&<div className="curve-report-studio-card"><h3>Report computation settings</h3><div className="curve-report-studio-controls">
      <label>Derivative method<select aria-label="Curve report derivative method" value={settings.derivatives??"auto"} onChange={event=>setSettings({...settings,derivatives:event.target.value as "auto"|"numerical"})}><option value="auto">Automatic / provided derivatives</option><option value="numerical">Numerical finite differences</option></select></label>
      {([["samples","Samples",17,2049,16],["tolerance","Geometric tolerance",1e-10,1,.0001],["regularityTolerance","Regularity threshold",1e-12,1,1e-7],["curvatureTolerance","Curvature threshold",1e-12,1,1e-8]] as const).map(([key,label,min,max,step])=><label key={key}>{label}<input aria-label={`Curve report ${label.toLowerCase()}`} type="number" min={min} max={max} step={step} value={settings[key]} onChange={event=>setSettings(reportSettings({...settings,[key]:Number(event.target.value)}))}/></label>)}
    </div><p>Settings apply when you generate a new report. Saved snapshots retain the settings used for their measurements.</p></div>}
    {tab==="publication"&&<><h3>Publication and PDF</h3><label>Report title<input aria-label="Curve report title" value={publication.title} maxLength={160} onChange={event=>setPublication({...publication,title:event.target.value})}/></label>
      <label>Author<input aria-label="Curve report author" value={publication.author} maxLength={160} onChange={event=>setPublication({...publication,author:event.target.value})}/></label>
      <label>Notes<textarea aria-label="Curve report notes" value={publication.notes} maxLength={4000} onChange={event=>setPublication({...publication,notes:event.target.value})}/></label>
      <label><input type="checkbox" checked={publication.landscape} onChange={event=>setPublication({...publication,landscape:event.target.checked})}/>Landscape A4</label>
      <div className="curve-report-studio-controls"><button type="button" disabled={!report||pdfBusy||publicationJob.busy} onClick={()=>void renderPdf(true)}>Export PDF</button>
        <button type="button" disabled={!report||pdfBusy||publicationJob.busy} onClick={()=>void renderPdf(false)}>{pdfBusy?"Rendering PDF…":"Preview PDF pages"}</button>
        <button type="button" disabled={!report||pdfBusy||publicationJob.busy} onClick={()=>void exportPublication("html")}>Export publication HTML</button>
        <button type="button" disabled={!report||pdfBusy||publicationJob.busy} onClick={()=>void exportPublication("json")}>Export combined JSON</button>
        <button type="button" disabled={!report||pdfBusy||publicationJob.busy} onClick={()=>void exportPublication("csv")}>Export combined CSV</button></div>
      <p>PDF includes the retained curve view, vector charts, measurements, methods, diagnostics, provenance, and any recorded comparison or reliability study.</p>
      {pdfUrl&&<iframe className="curve-report-pdf-preview" title="Curve PDF page preview" src={pdfUrl}/>}
    </>}
    {report&&tab!=="snapshots"&&<div className="curve-report-studio-controls"><input aria-label="Curve snapshot name" placeholder="Name this report snapshot" maxLength={160} value={name} onChange={event=>setName(event.target.value)}/>
      <button type="button" disabled={busy} onClick={save}>Save complete snapshot</button></div>}
  </section>;
}
