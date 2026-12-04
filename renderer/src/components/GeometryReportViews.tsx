import {useEffect,useMemo,useRef,useState} from "react";
import type {WebGLRenderer} from "three";
import type {GeometryReportSource} from "../geometry/geometryReport";
import {geometryEvidenceFingerprint} from "../geometry/evidenceLayers";
import {renderReportObjectView,type ReportImageObject} from "../geometry/renderReportObjectView";
import {REPORT_OBJECT_VIEWS,REPORT_VIEW_LABELS,REPORT_FIGURE_LIMIT,reportFiguresForSnapshot,reportFigureFreshness,addReportFigure,type GeometryReportFigure,type ReportObjectView} from "../geometry/reportFigures";
import {acquireViewerRenderer,releaseViewerRenderer} from "./viewerRendererPool";
import "./geometryReportViews.css";
type ImageResult={figure?:GeometryReportFigure;error?:string};
const PAGE_SIZE=8;
export function GeometryReportFigureGallery({figures,sources,onRemove,automaticIds=[],resolveObject}:{figures:readonly GeometryReportFigure[];sources:readonly GeometryReportSource[];onRemove?:(id:string)=>void;automaticIds?:readonly string[];resolveObject?:(id:string)=>ReportImageObject|null}){
  const fingerprints=useMemo(()=>{const result=new Map<string,string>();if(resolveObject)for(const id of new Set(figures.flatMap(figure=>figure.sourceId?[figure.sourceId]:[]))){try{const object=resolveObject(id);if(object)result.set(id,geometryEvidenceFingerprint(object.mesh));}catch{/* Recorded image remains available when live geometry cannot be resolved. */}}return result;},[figures,resolveObject]);
  return <div className="geometry-report-figure-grid" data-testid="geometry-report-figures">{figures.map(figure=><figure key={figure.id} data-view={figure.view} data-source-id={figure.sourceId??"scene"}>
    <img src={figure.dataUrl} alt={`${figure.sourceLabel} · ${figure.view==="viewer"?"Captured viewer":REPORT_VIEW_LABELS[figure.view]} · recorded revision ${figure.sourceRevision??"scene"}`}/>
    <figcaption><strong>{figure.sourceLabel}</strong><span>{figure.view==="viewer"?"Captured viewer":REPORT_VIEW_LABELS[figure.view]} · {figure.sourceId===null?"scene":`r${figure.sourceRevision??"—"}`} · {reportFigureFreshness(figure,sources,figure.sourceId?fingerprints.get(figure.sourceId):undefined)}</span>
      <small>{figure.caption}</small><small>{figure.createdAt}</small>
      {automaticIds.includes(figure.id)?<small>Current page preview · included automatically</small>:onRemove&&<button type="button" onClick={()=>onRemove(figure.id)}>Remove figure</button>}</figcaption>
  </figure>)}</div>;
}
export function GeometryReportViews({sources,selectedObjectId,resolveObject,figures,onFiguresChange,onPreviewsChange,onOpenView,onCaptureViewer,compact,active,view,onViewChange,onShowViews}:{
  sources:readonly GeometryReportSource[];selectedObjectId:string|null;resolveObject:(id:string)=>ReportImageObject|null;
  figures:readonly GeometryReportFigure[];onFiguresChange:(figures:GeometryReportFigure[])=>void;onPreviewsChange:(figures:GeometryReportFigure[])=>void;
  onOpenView:(id:string,view:ReportObjectView)=>void;onCaptureViewer:()=>void;compact:boolean;active:boolean;view:ReportObjectView;onViewChange:(view:ReportObjectView)=>void;onShowViews:()=>void;
}){
  const [page,setPage]=useState(0),[images,setImages]=useState(new Map<string,ImageResult>()),[retry,setRetry]=useState(0);
  const [notice,setNotice]=useState("");
  const renderer=useRef<WebGLRenderer|null>(null),cache=useRef(new Map<string,ImageResult>()),previewsCallback=useRef(onPreviewsChange);previewsCallback.current=onPreviewsChange;
  const hashes=useRef(new WeakMap<object,{indices:unknown;value:string}>());
  const totalPages=Math.max(1,Math.ceil(sources.length/PAGE_SIZE)),safePage=Math.min(page,totalPages-1);
  const selected=sources.find(source=>source.id===selectedObjectId)??sources[0];
  const tasks=useMemo(()=>{
    const wanted=[...(selected?[{source:selected,view}]:[]),...sources.slice(safePage*PAGE_SIZE,(safePage+1)*PAGE_SIZE).map(source=>({source,view:compact?view:"isometric" as ReportObjectView}))];
    const seen=new Set<string>();return wanted.flatMap(task=>{
      let object:ReportImageObject|null=null,error="";try{object=resolveObject(task.source.id);}catch{error="Display geometry unavailable.";}
      let fingerprint="unavailable";
      if(object){const prior=hashes.current.get(object.mesh.positions);fingerprint=prior?.indices===object.mesh.indices?prior.value:geometryEvidenceFingerprint(object.mesh);hashes.current.set(object.mesh.positions,{indices:object.mesh.indices,value:fingerprint});}
      const key=`${task.source.id}:${task.source.revision}:${fingerprint}:${task.view}:${object?.color}`;if(seen.has(key))return[];seen.add(key);return[{...task,key,object,error}];
    });
  },[sources,selected,view,safePage,compact,resolveObject]);
  const taskKey=tasks.map(task=>task.key).join("|");
  useEffect(()=>()=>{if(renderer.current)releaseViewerRenderer(renderer.current);renderer.current=null;},[]);
  useEffect(()=>{
    if(!active)return;let cancelled=false;
    void(async()=>{
      for(const task of tasks){
        if(cancelled)return;
        let result=cache.current.get(task.key);
        if(!result){
          await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));if(cancelled)return;
          try{if(!task.object)throw new Error(task.error||"No display geometry available for this object.");
            renderer.current??=acquireViewerRenderer(true,"geometry-report");result={figure:renderReportObjectView(renderer.current,task.object,task.source,task.view)};
          }catch(error){result={error:error instanceof Error?error.message:"Object image unavailable."};}
        }
        cache.current.delete(task.key);cache.current.set(task.key,result);while(cache.current.size>48)cache.current.delete(cache.current.keys().next().value!);
        if(!cancelled)setImages(new Map(cache.current));
      }
    })();
    return()=>{cancelled=true;};
    // Task keys include revision, geometry fingerprint, camera and material; unrelated analyses do not rerender images.
  },[taskKey,active,retry]);
  const previews=tasks.flatMap(task=>images.get(task.key)?.figure?[images.get(task.key)!.figure!]:[]);
  const previewKey=previews.map(figure=>figure.id).join("|");
  useEffect(()=>{if(active)previewsCallback.current(previews);},[previewKey,active]);
  const combined=useMemo(()=>reportFiguresForSnapshot(figures,previews),[figures,previewKey]);
  const automaticIds=combined.filter(figure=>!figures.some(pin=>pin.id===figure.id)).map(figure=>figure.id);
  const omitted=new Set([...figures,...previews].map(figure=>figure.id)).size-combined.length;
  const hero=tasks[0]?images.get(tasks[0].key):undefined;
  const pin=(figure:GeometryReportFigure)=>{const next=addReportFigure(figures,figure);setNotice(next.error||"View added to the report.");if(!next.error)onFiguresChange(next.figures);};
  return <section className={`geometry-report-object-views${compact?" geometry-report-object-views--compact":""}`} data-testid="geometry-report-object-views" aria-label="Object views and report figures">
    <div className="geometry-report-views-heading"><div><span>VISUAL RECORD</span><h3>Object views</h3></div>
      {compact&&<button type="button" onClick={onShowViews}>Open Views</button>}</div>
    <p>{compact?"Scene previews · select an image to focus the viewer. Open Views for larger images, camera choices and saved figures.":"Actual display geometry · world axes · isolated shaded objects. Ready page images are included in Save, JSON and Print within the figure budget. Add views to keep them when changing pages."}</p>
    <div className="geometry-report-view-controls" aria-label="Object camera views">{!compact&&REPORT_OBJECT_VIEWS.map(option=><button type="button" key={option} aria-pressed={option===view} onClick={()=>onViewChange(option)}>{REPORT_VIEW_LABELS[option]}</button>)}
      <button type="button" onClick={onCaptureViewer}>Capture current viewer</button><button type="button" onClick={()=>{for(const task of tasks)cache.current.delete(task.key);setRetry(value=>value+1);}}>Refresh images</button></div>
    <small className="geometry-report-view-progress" aria-live="polite">{previews.length}/{tasks.length} views ready · {combined.length}/{REPORT_FIGURE_LIMIT} report figures</small>
    {notice&&<p aria-live="polite">{notice}</p>}
    {omitted>0&&<p role="alert">{omitted} preview(s) exceed the report budget and are not included. Remove recorded figures to include more previews.</p>}
    {!compact&&selected&&<div className="geometry-report-view-hero">
      {hero?.figure?<img data-testid="geometry-report-view-hero" src={hero.figure.dataUrl} alt={`${selected.label} · ${REPORT_VIEW_LABELS[view]}`}/>:<div className="geometry-report-view-placeholder">{hero?.error??"Rendering object view…"}</div>}
      <div><strong>{selected.label}</strong><span>{REPORT_VIEW_LABELS[view]} · r{selected.revision??"—"}</span><small>{hero?.figure?.caption}</small></div>
      <small>Images are orthographic. Opening a view sets the live viewer’s camera direction.</small>
      <button type="button" onClick={()=>onOpenView(selected.id,view)}>Open this view in viewer</button>
      <button type="button" disabled={!hero?.figure||figures.some(figure=>figure.id===hero.figure?.id)||figures.length>=REPORT_FIGURE_LIMIT} onClick={()=>hero?.figure&&pin(hero.figure)}>Add this view to report</button>
    </div>}
    <div className="geometry-report-object-image-grid" data-testid="geometry-report-object-images">{sources.slice(safePage*PAGE_SIZE,(safePage+1)*PAGE_SIZE).map(source=>{
      const task=tasks.find(task=>task.source.id===source.id&&task.view===(compact?view:"isometric")),result=task?images.get(task.key):undefined;
      return <article key={source.id} data-selected={source.id===selected?.id}>
        <button type="button" className="geometry-report-object-image" aria-label={`Open ${source.label} ${REPORT_VIEW_LABELS[compact?view:"isometric"]} in viewer`} onClick={()=>{const orientation=compact?view:"isometric";if(orientation!==view)onViewChange(orientation);onOpenView(source.id,orientation);}}>
          {result?.figure?<img src={result.figure.dataUrl} alt={`${source.label} · ${REPORT_VIEW_LABELS[compact?view:"isometric"]}`} loading="lazy"/>:<div className="geometry-report-view-placeholder">{result?.error??"Rendering…"}</div>}
          <strong>{source.label}</strong><small>r{source.revision??"—"} · {task?.object?.hidden?"hidden in scene":source.status}</small></button>
        <button type="button" aria-label={`Add ${source.label} view to report`} disabled={!result?.figure||figures.some(figure=>figure.id===result.figure?.id)||figures.length>=REPORT_FIGURE_LIMIT} onClick={()=>result?.figure&&pin(result.figure)}>Add view</button>
      </article>;
    })}</div>
    {!sources.length&&<p>No scene objects to image.</p>}
    {totalPages>1&&<div className="geometry-report-view-pagination"><button type="button" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>Previous objects</button><span>Page {safePage+1}/{totalPages} · {sources.length} objects</span><button type="button" disabled={safePage===totalPages-1} onClick={()=>setPage(safePage+1)}>Next objects</button></div>}
    <div className="geometry-report-figures"><h4>Figures in this report ({combined.length})</h4>
      <p>Recorded images retain their camera and source revision. Changed or removed sources are marked; images are not independent analysis evidence. Up to {REPORT_FIGURE_LIMIT} figures / 2 MiB per report.</p>
      <GeometryReportFigureGallery figures={combined} sources={sources} automaticIds={automaticIds} resolveObject={resolveObject} onRemove={id=>onFiguresChange(figures.filter(figure=>figure.id!==id))}/>
      {!combined.length&&<p>No images captured yet. Viewer capture is available if isolated rendering is unsupported.</p>}
    </div>
  </section>;
}
