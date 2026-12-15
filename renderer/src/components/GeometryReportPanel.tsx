import { useMemo, useState, useRef, useEffect, useLayoutEffect } from "react";
import type { GeometryAnalysisOutput } from "../geometry/analysisPipeline";
import type { GeometryReportEvidence, GeometryReportModel, GeometryReportResult } from "../geometry/geometryReport";
import "./geometryReportPanel.css";
import { createGeometryReportEvidence, qualifySavedGeometryReportMeasurements, restorableGeometryReportSection } from "../geometry/geometryReport";
import { GEOMETRY_ANALYSIS_UPGRADE_WARNING } from "../geometry/analysisInfrastructure";
import { GeometryReportComparison } from "./GeometryReportComparison";
import { GEOMETRY_EXACT_SURFACE_PRESETS } from "../geometry/exactSurfaceAnalysis";
import { GEOMETRY_EXACT_CURVE_PRESETS } from "../geometry/exactCurveAnalysis";
import { DEFAULT_REPORT_OPTIONS, type ReportComputeOptions } from "../geometry/reportComputation";
import type { ReportQueueItem } from "../geometry/useReportQueue";
import type {GeometryStudySettings} from "../geometry/geometryStudy";
import type {EvidenceQuantity} from "../geometry/evidenceLayers";
import {evidenceQuantityForOutput} from "../geometry/evidenceLayerRendering";
import {GeometryReportViews,GeometryReportFigureGallery} from "./GeometryReportViews";
import {normalizeReportFigures,REPORT_OBJECT_VIEWS,type GeometryReportFigure,type ReportObjectView} from "../geometry/reportFigures";
import type {ReportImageObject} from "../geometry/renderReportObjectView";

type Props = {
  navigationRequest?: GeometryReportNavigationRequest;
  onReturnToJourney?:()=>void;
  model: GeometryReportModel;
  viewerImage: string | null;
  savedReports: readonly GeometryReportEvidence[];
  onClose: () => void;
  onSelectObject: (id: string) => void;
  onFocusObject: (id: string) => void;
  onSelectResult: (id: string, sourceId: string) => void;
  onRestoreSection?: (id: string) => void;
  onOpenAtlas: (id?: string) => void;
  onOpenFeature: (id: string) => void;
  onComputeSection: (id: GeometryReportSectionId) => void;
  onSave: () => void;
  onExport: (format: "json" | "csv") => void;
  onExportSaved: (index: number) => void;
  onPrint: () => void;
  notice: string;
  options?: ReportComputeOptions;
  onOptionsChange?: (options:ReportComputeOptions)=>void;
  queue?: readonly ReportQueueItem[];
  busy?: boolean;
  onRunQueue?: (ids:readonly string[],sections:readonly GeometryReportSectionId[])=>void;
  onCancelQueue?: ()=>void;
  expanded?: boolean;
  onExpandedChange?: (value:boolean)=>void;
  width?: number;
  onWidthChange?: (width:number)=>void;
  studySettings?:GeometryStudySettings;
  onStudySettingsChange?:(settings:GeometryStudySettings)=>void;
  evidencePanel?:React.ReactNode;
  onActivateEvidence?:(sourceId:string,quantity:EvidenceQuantity)=>void;
  onResolveFailure?:(sourceId:string,action:"quality"|"tessellation"|"chart"|"diagnostics")=>void;
  resolutionPreview?:React.ReactNode;
  resolveImageObject?:(id:string)=>ReportImageObject|null;
  figures?:readonly GeometryReportFigure[];
  onFiguresChange?:(figures:GeometryReportFigure[])=>void;
  onFigurePreviewsChange?:(figures:GeometryReportFigure[])=>void;
  onOpenObjectView?:(id:string,view:ReportObjectView)=>void;
  onCaptureViewerFigure?:()=>void;
};
export type GeometryReportSectionId = "measurements" | "curves" | "surfaces" | "topology" | "intrinsic" | "comparison";
export type GeometryReportNavigationRequest={serial:number;tab:"analysis"|"views"|"lineage"|"registry"|"saved"|"compare";section?:string;scope?:"selected"|"scene"};

const groups: Readonly<Record<string, string>> = {
  "basic-metrics": "Size & position", measurement: "Measurements", "section-analysis": "Sections",
  "curve-analysis": "Curves & edges", "surface-analysis": "Surface differential",
  "intrinsic-geometry": "Intrinsic geometry", "topology-summary": "Topology",
  diagnostics: "Validity", "feature-analysis": "Features",
  "sampled-fields": "Sampled fields", comparison: "Exact ↔ discrete",
  "differential-geometry": "Mesh handoff",
};
const analysisSections = [
  { id: "measurements", title: "Measurements & sections", kinds: ["basic-metrics", "measurement", "section-analysis"],
    detail: "Compute mesh area, volume, centroid and bounds. Canonical sections use the separate Measurement tools." },
  { id: "curves", title: "Curves & edges", kinds: ["curve-analysis"],
    detail: "Analyze the selected scene curve, or an explicitly chosen preset; picked display edges are reported separately." },
  { id: "surfaces", title: "Surface curvature & principal frame", kinds: ["surface-analysis", "sampled-fields"],
    detail: "Analyze the object's supported source, planar face interiors, or qualified Mesh samples: k₁, k₂, H, K and directions." },
  { id: "topology", title: "Topology & validity", kinds: ["topology-summary", "diagnostics"],
    detail: "Compute mesh topology: vertices, edges, faces, boundaries and manifold state." },
  { id: "intrinsic", title: "Intrinsic paths & features", kinds: ["intrinsic-geometry", "feature-analysis"],
    detail: "Analyze metric and geodesics on the selected analytic surface preset." },
  { id: "comparison", title: "Comparison & Mesh handoff", kinds: ["comparison", "differential-geometry"],
    detail: "Compare the selected analytic surface with its chosen discrete target." },
] as const;
const value = (v: unknown): string => typeof v === "number" ? Number.isFinite(v) ? v.toPrecision(6) : "undefined"
  : Array.isArray(v) ? v.map(value).join(", ") : v == null ? "—" : String(v);

function ResultOutput({ output,onActivate }: { output: GeometryAnalysisOutput;onActivate?:(quantity:EvidenceQuantity)=>void }) {
  if (output.kind === "table") return <div className="geometry-report-table-wrap"><table>
    <thead><tr>{output.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
    <tbody>{output.rows.slice(0, 36).map((row, index) => <tr key={index}>
      {row.map((cell, cellIndex) => <td key={cellIndex}>{value(cell)}</td>)}
    </tr>)}</tbody>
  </table>{output.rows.length > 36 && <small>{output.rows.length - 36} more rows in JSON/CSV</small>}</div>;
  if (output.kind === "curve") return <div className="geometry-report-output">
    <span>{output.label}</span><strong>{output.points.length} points · {output.closed ? "closed" : "open"}</strong>
  </div>;
  return <div className="geometry-report-output">
    <span>{evidenceQuantityForOutput(output.id)&&onActivate?<button type="button" className="geometry-report-quantity-button" onClick={()=>onActivate(evidenceQuantityForOutput(output.id)!)} title="Show this quantity on the source object">{output.label} ↗</button>:output.label}</span><strong>{value(output.value)} {output.unit ?? ""}</strong>
  </div>;
}

function ResultCard({ result, onSelectResult, onRestoreSection, onActivateEvidence }: {
  result: GeometryReportResult;
  onSelectResult: Props["onSelectResult"];
  onRestoreSection?: Props["onRestoreSection"];
  onActivateEvidence?: Props["onActivateEvidence"];
}) {
  const restorePlane = restorableGeometryReportSection(result, result.currentRevision);
  return <details className="geometry-report-result" data-status={result.status}
    open={["basic-metrics", "measurement", "surface-analysis", "curve-analysis", "topology-summary"].includes(result.kind)}>
    <summary><span><strong>{groups[result.kind] ?? result.label}</strong><small>{result.sourceLabel} · r{result.sourceRevision} · {result.method}</small></span>
      <b>{result.status==="current"?"✓":result.status==="stale"?"↻":"!"} {result.status}</b></summary>
    <div className="geometry-report-result-body">
      <p>{result.reason}</p>
      {result.basis && <p className="geometry-report-basis">{result.basis}</p>}
      {result.status === "current" ? result.outputs.map(output => <ResultOutput key={output.id} output={output} onActivate={result.field?quantity=>onActivateEvidence?.(result.sourceId,quantity):undefined}/>)
        : <p className="geometry-report-muted">{result.status==="stale"?"Recorded values withheld from report and exports until recomputed.":"No qualified values are available for this result; see the reason above."}</p>}
      {result.warnings.map((warning, index) => <p className="geometry-report-warning" key={index}>{warning}</p>)}
      <button type="button" onClick={() => onSelectResult(result.id, result.sourceId)}>Locate result in viewer</button>
      {result.kind === "section-analysis" && onRestoreSection && <>
        <button type="button" disabled={!restorePlane} onClick={() => onRestoreSection(result.id)}>Restore measured cut</button>
        {result.status === "current" && !restorePlane &&
          <p className="geometry-report-muted">Measure the section again to record its world-space plane.</p>}
      </>}
    </div>
  </details>;
}

export function GeometryReportPanel({ model, viewerImage, savedReports: recordedReports, onClose, onSelectObject, onFocusObject, onSelectResult, onRestoreSection, onOpenAtlas,
  onOpenFeature, onComputeSection, onSave, onExport, onExportSaved, onPrint, notice,
  options=DEFAULT_REPORT_OPTIONS,onOptionsChange,queue=[],busy=false,onRunQueue,onCancelQueue,expanded=false,onExpandedChange,
  width=52,onWidthChange,studySettings,onStudySettingsChange,evidencePanel,onActivateEvidence,onResolveFailure,resolutionPreview,
  resolveImageObject,figures=[],onFiguresChange,onFigurePreviewsChange,onOpenObjectView,onCaptureViewerFigure,navigationRequest,onReturnToJourney }: Props) {
  const savedReports = useMemo(() => recordedReports.map(qualifySavedGeometryReportMeasurements), [recordedReports]);
  const [tab, setTab] = useState<"analysis" | "views" | "lineage" | "registry" | "saved" | "compare">("analysis");
  const [localView,setLocalView]=useState<ReportObjectView>("isometric");
  const [expandedSavedFigures,setExpandedSavedFigures]=useState<ReadonlySet<number>>(new Set());
  const objectView=REPORT_OBJECT_VIEWS.includes(studySettings?.objectView as ReportObjectView)?studySettings!.objectView!:localView;
  const [scope, setScope] = useState<"selected" | "scene">("scene");
  const [query, setQuery] = useState("");
  const [localChecked,setLocalChecked]=useState<string[]>([]),[localBatch,setLocalBatch]=useState<"measurements"|"topology"|"surfaces"|"all">("all");
  const checked=studySettings?.checked??localChecked,batch=studySettings?.workload??localBatch;
  const setChecked=(next:React.SetStateAction<string[]>)=>{const values=typeof next==="function"?next(checked):next;setLocalChecked(values);if(studySettings)onStudySettingsChange?.({...studySettings,checked:values});};
  const setBatch=(workload:typeof batch)=>{setLocalBatch(workload);if(studySettings)onStudySettingsChange?.({...studySettings,workload});};
  const panelRef=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const root=panelRef.current?.parentElement;
    const header=document.querySelector<HTMLElement>('[data-testid="workspace-header"]');
    if(!root||!header)return;
    let previous=-1;
    const update=()=>{
      const top=Math.max(12,Math.ceil(header.getBoundingClientRect().bottom)+8);
      if(top!==previous){root.style.setProperty("--geometry-report-top",`${top}px`);previous=top;}
      root.toggleAttribute("data-report-short",window.innerHeight-top-48<380);
    };
    update();
    const observer=new ResizeObserver(update);observer.observe(header);
    window.addEventListener("resize",update);
    return()=>{observer.disconnect();window.removeEventListener("resize",update);root.style.removeProperty("--geometry-report-top");root.removeAttribute("data-report-short");};
  },[]);
  useEffect(()=>{
    if(!navigationRequest)return;
    setTab(navigationRequest.tab);setQuery("");
    if(navigationRequest.scope)setScope(navigationRequest.scope);
  },[navigationRequest]);
  useEffect(()=>{
    // A previous tab's hidden sections have no bounds. Wait for the requested tab's DOM commit.
    if(!navigationRequest||tab!==navigationRequest.tab)return;
    let second=0;
    const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{
      const exporter=panelRef.current?.querySelector<HTMLDetailsElement>(".geometry-report-export");
      if(exporter)exporter.open=navigationRequest.section==="save";
      const selector=navigationRequest.section==="basis"?".geometry-report-basis":navigationRequest.section==="save"?".geometry-report-export":navigationRequest.section==="queue"?".geometry-report-queue-controls"
        :navigationRequest.section?.startsWith("evidence")||navigationRequest.section==="resolution"?'[data-testid="geometry-evidence-panel"]'
        :navigationRequest.section?`[data-testid="geometry-report-section-${navigationRequest.section}"]`:".geometry-report-body";
      const element=panelRef.current?.querySelector<HTMLElement>(selector)??panelRef.current?.querySelector<HTMLElement>(".geometry-report-body");
      if(element instanceof HTMLDetailsElement)element.open=true;
      const body=panelRef.current?.querySelector<HTMLElement>(".geometry-report-body");
      if(body&&element&&body.contains(element))body.scrollTo({top:element===body?0:Math.max(0,body.scrollTop+element.getBoundingClientRect().top-body.getBoundingClientRect().top),behavior:"instant"});
    });});
    return()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);};
  },[navigationRequest,tab]);
  const closeRef=useRef(onClose);closeRef.current=onClose;
  useEffect(()=>{
    const root=panelRef.current?.parentElement;
    const prior=document.activeElement as HTMLElement|null;
    panelRef.current?.querySelector<HTMLButtonElement>('[aria-label="Close Geometry Report"]')?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!event.defaultPrevented){event.preventDefault();closeRef.current();return;}
      if(event.key!=="Tab"||!root)return;
      const controls=Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')).filter(element=>element.getClientRects().length>0);
      const first=controls[0],last=controls.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    root?.addEventListener("keydown",key);
    return ()=>{root?.removeEventListener("keydown",key);if(prior?.isConnected)prior.focus();};
  },[]);
  const resize=(event:React.PointerEvent)=>{
    const handle=event.currentTarget as HTMLElement;handle.setPointerCapture(event.pointerId);
    const parent=panelRef.current?.parentElement?.getBoundingClientRect(); if(!parent)return;
    handle.onpointermove=move=>onWidthChange?.(Math.max(32,Math.min(72,(parent.right-move.clientX)/parent.width*100)));
    handle.onpointerup=()=>{handle.onpointermove=null;handle.onpointerup=null;};
  };
  const visibleResults = useMemo(() => model.results.filter(result =>
    (scope === "scene" || !model.selectedObjectId || result.sourceId === model.selectedObjectId)
    && (!query || `${result.label} ${result.kind} ${result.sourceLabel} ${result.method} ${result.outputs.map(o => o.label).join(" ")}`
      .toLowerCase().includes(query.toLowerCase()))), [model, scope, query]);
  const visibleFeatures = useMemo(() => model.features.filter(feature =>
    !query || `${feature.title} ${feature.id} ${feature.family ?? ""}`.toLowerCase().includes(query.toLowerCase())), [model.features, query]);
  const current = visibleResults.filter(result => result.status === "current").length;
  const affected = visibleResults.filter(result => ["stale","broken","unavailable"].includes(result.status)).length
    + model.lineage.filter(node => !node.resultId?.startsWith("live:") && ["stale", "frozen", "broken", "failed"].includes(node.status)
      && (scope === "scene" || !model.selectedObjectId || node.sourceId === model.selectedObjectId
        || node.objectId === model.selectedObjectId)).length;
  const scalarHighlights = visibleResults.filter(result => result.status === "current").flatMap(result =>
    result.outputs.filter(output => output.kind === "scalar").map(output => ({ ...output, source: result.sourceLabel,
      method: result.basis ?? result.method }))).slice(0, 12);
  const lineageGroups = model.lineageGroups.filter(group =>
    (scope === "scene" || !model.selectedObjectId || group.sourceId === model.selectedObjectId)
    && (!query || `${group.sourceLabel} ${group.sourceId}`.toLowerCase().includes(query.toLowerCase())
      || group.descendants.some(node => `${node.label} ${node.kind} ${node.status}`.toLowerCase().includes(query.toLowerCase()))));
  return <section ref={panelRef} className="geometry-report" aria-label="Geometry Report" data-testid="geometry-report">
    <div className="geometry-report-resize" role="separator" aria-label="Resize report" aria-orientation="vertical"
      tabIndex={0} aria-valuemin={32} aria-valuemax={72} aria-valuenow={Math.round(width)} onPointerDown={resize}
      onKeyDown={event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();onWidthChange?.(Math.max(32,Math.min(72,width+(event.key==="ArrowLeft"?2:-2))));}}}/>
    <header className="geometry-report-header">
      <div><span className="geometry-report-kicker">GEOMETRY</span>
        <h2>Geometry Report</h2>
        <p>{scope==="scene"?`Whole scene · ${model.sceneObjectCount} object${model.sceneObjectCount===1?"":"s"}`:`${model.selectedObjectName??"No selection"} · r${model.selectedRevision??"—"}`}</p></div>
      {onReturnToJourney&&<button type="button" onClick={onReturnToJourney}>← Journey</button>}
      <button type="button" onClick={()=>onExpandedChange?.(!expanded)} aria-label={expanded?"Restore report workspace":"Expand report workspace"}>{expanded?"↙ Restore":"↗ Expand"}</button>
      <button type="button" onClick={onClose} aria-label="Close Geometry Report">Close</button>
    </header>
    <div className="geometry-report-print-viewer">{viewerImage
      ? <img src={viewerImage} alt="Captured Geometry viewer" />
      : <p>Viewer image unavailable in this session.</p>}</div>
    <div className="geometry-report-controls">
      <div role="tablist" aria-label="Report sections" onKeyDown={event=>{
        const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const index=tabs.indexOf(event.target as HTMLButtonElement);
        const next=event.key==="ArrowRight"?(index+1)%tabs.length:event.key==="ArrowLeft"?(index+tabs.length-1)%tabs.length:event.key==="Home"?0:event.key==="End"?tabs.length-1:null;
        if(next!==null){event.preventDefault();tabs[next]?.focus();tabs[next]?.click();}
      }}>
        {(["analysis", "views", "lineage", "compare", "registry", "saved"] as const).map(item => <button key={item} type="button" role="tab"
          aria-selected={tab === item} onClick={() => setTab(item)}>{item === "analysis" ? "Analysis" : item === "views"?"Views":item === "lineage" ? "Lineage"
            : item === "compare" ? "Compare" : item === "registry" ? `Registry (${model.features.length})` : `Saved (${savedReports.length})`}</button>)}
      </div>
      <div className="geometry-report-filters"><label>Scope <select value={scope} onChange={event => setScope(event.target.value as typeof scope)}>
        <option value="selected">Selected object</option><option value="scene">Whole scene</option></select></label>
        <label>Find <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Area, curvature, edge…" /></label></div>
      <details className="geometry-report-export"><summary>Save / Export</summary><div>
        <button type="button" onClick={onSave}>Save</button><button type="button" onClick={()=>onExport("json")}>JSON</button>
        <button type="button" onClick={()=>onExport("csv")}>CSV</button><button type="button" onClick={onPrint}>Print</button></div></details>
    </div>
    {notice&&<div className="geometry-report-notice" data-state={!busy&&queue.some(item=>item.status==="failed")?"warning":"info"} role="status">{notice}</div>}
    <div className="geometry-report-body">
      <div className="geometry-report-summary">
        <div><span>Scene objects</span><strong>{model.sceneObjectCount}</strong></div>
        <div><span>Current analyses</span><strong>{current}</strong></div>
        <div><span>Need attention</span><strong>{affected}</strong></div>
        <div><span>Registered features</span><strong>{model.features.length}</strong></div>
      </div>
      {resolveImageObject&&<div className="geometry-report-tab-content" data-active={tab==="analysis"||tab==="views"}>
        <GeometryReportViews sources={model.sources} selectedObjectId={model.selectedObjectId} resolveObject={resolveImageObject}
          figures={figures} onFiguresChange={value=>onFiguresChange?.(value)} onPreviewsChange={value=>onFigurePreviewsChange?.(value)}
          compact={tab!=="views"} active={tab==="analysis"||tab==="views"} onShowViews={()=>setTab("views")} view={objectView}
          onViewChange={value=>{setLocalView(value);if(studySettings)onStudySettingsChange?.({...studySettings,objectView:value});}}
          onOpenView={(id,view)=>{onFocusObject(id);setScope("selected");onOpenObjectView?.(id,view);}}
          onCaptureViewer={()=>onCaptureViewerFigure?.()}/>
      </div>}
      <div className="geometry-report-tab-content" data-active={tab === "analysis"}>
      {evidencePanel}
      <section className="geometry-report-sources" data-testid="geometry-report-sources">
        <div className="geometry-report-section-head"><div><span>SCENE COVERAGE</span><h3>Objects in this scene</h3></div></div>
        <p className="geometry-report-muted">All objects are listed, including those without analysis. Select an object to focus its results and compute new evidence.</p>
        <div className="geometry-report-table-wrap"><table className="geometry-report-object-table"><thead><tr>
          <th><input type="checkbox" aria-label="Select all report objects" checked={!!model.sources.length&&model.sources.every(s=>checked.includes(s.id))}
            onChange={event=>setChecked(event.target.checked?model.sources.map(s=>s.id):[])}/></th>
          <th>Object / revision</th><th>Area · scene-unit²</th><th>Volume · scene-unit³</th><th>Evidence</th></tr></thead><tbody>{model.sources.filter(source => !query ||
          `${source.label} ${source.id}`.toLowerCase().includes(query.toLowerCase())).map(source =>
          <tr key={source.id} data-selected={model.selectedObjectId===source.id}><td><input type="checkbox" aria-label={`Queue ${source.label}`} checked={checked.includes(source.id)}
            onChange={event=>setChecked(previous=>event.target.checked?[...previous,source.id]:previous.filter(id=>id!==source.id))}/></td><td>
          <button type="button" className="geometry-report-source" key={source.id}
            data-testid={`geometry-report-source-${source.id}`} aria-pressed={scope === "selected" && model.selectedObjectId === source.id}
            onClick={() => { onFocusObject(source.id); setScope("selected"); }}>
            <span><strong>{source.label}</strong><small>r{source.revision ?? "—"} · {source.status}</small></span>
          </button></td><td>{source.area===null?"—":value(source.area)}</td><td>{source.volume===null?"—":value(source.volume)}</td>
          <td><span className="geometry-report-status">✓ {source.currentResults} current</span><small className={source.affectedResults?"geometry-report-attention":""}>{source.affectedResults?"! ":""}{source.affectedResults} affected</small></td></tr>)}
        </tbody></table></div>
        {!model.sources.length && <div className="geometry-report-empty">No Geometry objects in this scene.</div>}
        <div className="geometry-report-queue-controls"><label>Scene queue <select aria-label="Scene queue" value={batch} onChange={event=>setBatch(event.target.value as typeof batch)}>
          <option value="all">Metrics + topology + curvature</option><option value="measurements">Metrics</option><option value="topology">Topology</option><option value="surfaces">Curvature</option></select></label>
          <button type="button" disabled={busy||!checked.some(id=>model.sources.some(s=>s.id===id))} onClick={()=>onRunQueue?.(checked.filter(id=>model.sources.some(s=>s.id===id)),batch==="all"?["measurements","topology","surfaces"]:[batch])}>Run selected objects</button>
          <button type="button" disabled={!busy} onClick={onCancelQueue}>Cancel queue</button></div>
        {queue.length>0&&<details className="geometry-report-queue" open={busy}><summary>{busy?"◌ Running":"Queue finished"} · {queue.filter(item=>item.status==="complete").length}/{queue.length} complete · {queue.filter(item=>item.status==="failed").length} failed</summary>
          <progress aria-label="Scene analysis progress" max={queue.length} value={queue.filter(item=>!["queued","running"].includes(item.status)).length}/>
          <ol>{queue.map(item=><li key={item.id} data-status={item.status}><strong>{item.label}</strong> · {item.section} · {item.status}{item.error&&<small>{item.error}</small>}</li>)}</ol></details>}
      </section>
      {(model.results.some(result=>result.status==="unavailable")||queue.some(item=>item.status==="failed"))&&<section className="geometry-report-remediation" aria-label="Resolve failed analyses">
        <h4>Resolve failed analyses</h4>{model.sources.filter(source=>model.results.some(result=>result.sourceId===source.id&&result.status==="unavailable")).map(source=><div key={source.id}>
          <strong>{source.label}</strong><p>{model.results.find(result=>result.sourceId===source.id&&result.status==="unavailable")?.reason}</p>
          <button type="button" onClick={()=>onResolveFailure?.(source.id,"quality")}>Inspect invalid regions</button>
          <button type="button" onClick={()=>onResolveFailure?.(source.id,"tessellation")}>Preview finer tessellation</button>
          <button type="button" onClick={()=>onResolveFailure?.(source.id,"chart")}>Choose analysis basis</button>
          <button type="button" onClick={()=>onResolveFailure?.(source.id,"diagnostics")}>Open Mesh diagnostics</button></div>)}</section>}
      {resolutionPreview}
      <details className="geometry-report-basis" open><summary>Analysis target &amp; basis · {model.selectedObjectName??"none"}</summary>
        <div className="geometry-report-basis-controls"><label>Surface basis<select aria-label="Surface basis" value={options.basis} onChange={event=>onOptionsChange?.({...options,basis:event.target.value as ReportComputeOptions["basis"]})}>
          <option value="object">Selected object (exact chart or Mesh fallback)</option><option value="mesh">Selected display Mesh (discrete)</option><option value="preset">Explicit analytic preset</option></select></label>
          {options.basis==="preset"&&<label>Surface preset<select value={options.surfacePreset} onChange={event=>onOptionsChange?.({...options,surfacePreset:event.target.value})}>{GEOMETRY_EXACT_SURFACE_PRESETS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
          <label>Curve preset<select value={options.curvePreset} onChange={event=>onOptionsChange?.({...options,curvePreset:event.target.value})}>{GEOMETRY_EXACT_CURVE_PRESETS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          {(["u","v"] as const).map(axis=><label key={axis}>Normalized {axis}<input type="number" min={.001} max={.999} step={.05} value={options[axis]} onChange={event=>onOptionsChange?.({...options,[axis]:Math.max(.001,Math.min(.999,Number(event.target.value)||.5))})}/></label>)}</div>
        <p>Object charts include dimensions and world transform. Cylinder curvature covers the side wall. Mesh fallback gives discrete estimates. Curve presets remain separate from scene edges.</p>
      </details>
        <div className="geometry-report-section-head"><div><span>QUANTITATIVE EVIDENCE</span><h3>Measurements & analysis</h3></div>
          <button type="button" disabled={busy} onClick={() => onComputeSection("measurements")}>Compute basic metrics</button></div>
        <p className="geometry-report-muted">Compute targets the selected object ({model.selectedObjectName ?? "none"}). Results below include {scope === "scene" ? "the whole scene" : "that object"}.</p>
        {model.edge && <div className="geometry-report-edge" data-testid="geometry-report-selected-edge">
          <div><span>SELECTED EDGE · DISPLAY MESH</span><strong>Edge {model.edge.vertices.join("–")}</strong>
            <small>Source r{model.edge.sourceRevision} · measured between picked mesh vertices</small></div>
          <strong>{value(model.edge.length)} scene-unit</strong></div>}
        {scalarHighlights.length > 0 && <div className="geometry-report-highlights">
          {scalarHighlights.map((output, index) => <div key={`${output.source}-${output.id}-${index}`}>
            <span>{output.label}</span><strong>{value(output.value)} <small>{output.unit ?? ""}</small></strong>
            <small>{output.source} · {output.method}</small></div>)}
        </div>}
        {analysisSections.map(section => {
          const sectionResults = visibleResults.filter(result => (section.kinds as readonly string[]).includes(result.kind));
          if (query && !sectionResults.length) return null;
          return <section className="geometry-report-analysis-section" key={section.id} data-testid={`geometry-report-section-${section.id}`}>
            <div className="geometry-report-analysis-heading"><div><h4>{section.title}</h4><p>{section.detail}</p></div>
              <button type="button" disabled={busy} title={`Target: ${model.selectedObjectName??"none"}; basis: ${section.id==="curves"?options.curvePreset:options.basis}`} onClick={() => onComputeSection(section.id)}>{sectionResults.some(result =>
                result.sourceId === model.selectedObjectId) ? "Recompute" : "Compute"}</button></div>
            {sectionResults.length ? sectionResults.map(result => <ResultCard key={result.id} result={result} onSelectResult={onSelectResult} onRestoreSection={onRestoreSection} onActivateEvidence={onActivateEvidence} />)
              : <div className="geometry-report-empty">No recorded result in this scope. Compute for the selected object.</div>}
          </section>;
        })}
      </div>
      <div className="geometry-report-tab-content" data-active={tab === "lineage"}>
        <div className="geometry-report-section-head"><div><span>CONSTRUCTION RECORD</span><h3>Lineage & derived results</h3></div>
          <button type="button" onClick={() => onOpenAtlas(model.selectedObjectId ? `object:${model.selectedObjectId}` : undefined)}>Open Atlas</button></div>
        <p className="geometry-report-muted">Every scene object appears as a source. Expand one to inspect its downstream objects, operations, analyses, derived geometry and Mesh handoffs.</p>
        {lineageGroups.map(group => <details className="geometry-report-lineage-group" key={group.sourceId}
          open={!!query}>
          <summary><span><strong>{group.sourceLabel}</strong><small>source r{group.sourceRevision ?? "—"}</small></span>
            <b>{group.descendants.length} downstream</b></summary>
          <div className="geometry-report-lineage-group-body">
            <button type="button" className="geometry-report-lineage-focus" onClick={() => {
              onFocusObject(group.sourceId); setScope("selected");
            }}>Focus this object in report</button>
            <button type="button" className="geometry-report-lineage-focus" onClick={() => onSelectObject(group.sourceId)}>Open source in viewer</button>
            {group.descendants.map(node => <button className="geometry-report-lineage" type="button" key={node.id}
              data-status={node.status} onClick={() => node.resultId?.startsWith("live:")&&node.sourceId ? onSelectResult(node.resultId.slice(5),node.sourceId)
                : node.objectId ? onSelectObject(node.objectId) : node.sourceId ? onSelectObject(node.sourceId) : onOpenAtlas(node.id)}>
              <span><strong>{node.label}</strong><small>{node.lane} · {node.kind} · {node.reason ?? "Recorded in scene lineage"}</small></span>
              <b>{node.status}</b></button>)}
            {!group.descendants.length && <div className="geometry-report-empty">No recorded downstream objects or results for this source.</div>}
          </div>
        </details>)}
        {!lineageGroups.length && <div className="geometry-report-empty">No scene objects match this scope or search.</div>}
      </div>
      <div className="geometry-report-tab-content" data-active={tab === "registry"}>
        <div className="geometry-report-section-head"><div><span>COMPLETE GEOMETRY INVENTORY</span><h3>Feature coverage</h3></div></div>
        <p className="geometry-report-muted">Availability describes the command. Evidence counts come from current analyses and scene lineage; other tools do not create a direct report record.</p>
        {(["Create", "Edit", "View", "Analyze", "Export", "Study"] as const).map(group => {
          const features = visibleFeatures.filter(feature => feature.group === group);
          return features.length ? <div key={group} className="geometry-report-feature-group"><h4>{group} <small>{features.length}</small></h4>
            {features.map(feature => <button type="button" key={feature.id} className="geometry-report-feature"
              onClick={() => onOpenFeature(feature.id)}>
              <span><strong>{feature.title}</strong><small>{feature.id} · {feature.detail}</small></span>
              <span className="geometry-report-feature-status">{feature.availability ?? "supported"}<small>{feature.id === "geometry.report" || feature.id === "geometry.report-export"
                ? `${savedReports.length} saved snapshot(s)`
                : feature.id==="geometry.report-views"?`${savedReports.reduce((sum,report)=>sum+normalizeReportFigures(report.figures).length,0)} saved figure(s)`
                : feature.currentCount ? `${feature.currentCount} current evidence`
                  : feature.resultCount ? `${feature.resultCount} historical` : "no direct record"}</small></span>
            </button>)}</div> : null;
        })}
      </div>
      <div className="geometry-report-tab-content geometry-report-saved-tab" data-active={tab === "saved"}>
        <div className="geometry-report-section-head"><div><span>VERSIONED SNAPSHOTS</span><h3>Saved reports</h3></div></div>
        {savedReports.map((snapshot, index) => <div className="geometry-report-saved" key={`${snapshot.createdAt}-${index}`}>
          <span><strong>{snapshot.scope.selectedObjectName ?? "Scene"} · r{snapshot.scope.selectedRevision ?? "—"}</strong>
            <small>{snapshot.createdAt} · {snapshot.results.length} result records · {snapshot.features.length} registry features</small>
            {snapshot.results.some(result => result?.kind === "basic-metrics" && result.reason === GEOMETRY_ANALYSIS_UPGRADE_WARNING) &&
              <small>Measurements need recomputing with the current analysis.</small>}</span>
          <button type="button" onClick={() => onExportSaved(index)}>JSON</button>
          {!!normalizeReportFigures(snapshot.figures).length&&<details className="geometry-report-saved-figures" onToggle={event=>{const open=event.currentTarget.open;setExpandedSavedFigures(previous=>{const next=new Set(previous);if(open)next.add(index);else next.delete(index);return next;});}}><summary>Recorded figures ({normalizeReportFigures(snapshot.figures).length})</summary>
            {expandedSavedFigures.has(index)&&<GeometryReportFigureGallery figures={normalizeReportFigures(snapshot.figures)} sources={model.sources} resolveObject={resolveImageObject}/>}</details>}
        </div>)}
        {!savedReports.length && <div className="geometry-report-empty">No saved report snapshots. Use Save to record the current report.</div>}
      </div>
      <div className="geometry-report-tab-content" data-active={tab==="compare"}><GeometryReportComparison saved={savedReports}
        current={createGeometryReportEvidence(model)} onFocus={onFocusObject}
        before={studySettings?.beforeId?Math.max(0,savedReports.findIndex(report=>report.createdAt===studySettings.beforeId)):studySettings?.before}
        after={studySettings?.afterId?savedReports.findIndex(report=>report.createdAt===studySettings.afterId):studySettings?.after}
        onPairChange={(before,after)=>{if(studySettings)onStudySettingsChange?.({...studySettings,before,after,beforeId:savedReports[before]?.createdAt,afterId:after>=0?savedReports[after]?.createdAt:undefined});}}/></div>
      <footer>Values are shown only for current recorded results. Analytic definitions, display meshes and saved Mesh handoffs retain separate methods and revisions.</footer>
    </div>
  </section>;
}
