import { sameTemporalFieldSpace, verifiedTemporalFrame, defaultVectorField3DWorkspace, fieldExplorerWorkflow, projectTemporalFieldSourceStatus,
  projectTemporalSurfaceEventsStatus, projectTemporalPathlineStatus, reviseVectorField3DWorkspace,
  sampleVectorField3DSlice, type CurveDocument, type Math3DProject, type TemporalFieldSourceDocument,
  type TemporalSurfaceEvent, type VectorField3DDocument, type VerifiedTemporalTransfers } from "@math3d/core";
import { fieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";
import { analyzeDifference, defaultPolicy } from "./fieldDifferenceAnalysis";
import { residenceInterval } from "./fieldFlowGeometry";
import type { VectorField3DClipBounds } from "@math3d/core";

export function temporalPathResidence(curve: CurveDocument, clip: VectorField3DClipBounds, until: number) {
  const { domain, definition } = curve.source;
  const points = definition.points;
  const end = definition.settings?.requestedEndTime, steps = definition.settings?.maxSteps;
  if (definition.familyId !== "vector3d.temporal-pathline" || definition.settings?.method !== "fixed-rk4" ||
      typeof end !== "number" || end <= domain.min || typeof steps !== "number" ||
      !Number.isInteger(steps) || steps < 1 || !points || points.length < 2 || points.length > steps + 1 ||
      !Number.isFinite(until) || until < domain.min || until > domain.max) return null;
  const dt = (end - domain.min) / steps;
  if (domain.max !== domain.min + (points.length - 1) * dt) return null;
  let residence = 0;
  for (let i = 1; i < points.length; i++) {
    const start = domain.min + (i - 1) * dt;
    if (start >= until) break;
    const a = points[i - 1]!, b = points[i]!;
    if (a.length !== 3 || b.length !== 3 || [...a, ...b].some(value => !Number.isFinite(value))) return null;
    const hit = residenceInterval(a as [number, number, number], b as [number, number, number], clip);
    if (hit) residence += dt * Math.max(0, Math.min(hit[1], (until - start) / dt) - hit[0]);
  }
  return residence;
}

export function pathPoint(curve: CurveDocument, time:number) {
  const {domain,definition}=curve.source, points=definition.points;
  if (!points || points.length<2 || !Number.isFinite(time) || time<domain.min || time>domain.max ||
      domain.min>=domain.max || definition.familyId !== "vector3d.temporal-pathline" ||
      definition.settings?.method !== "fixed-rk4") return null;
  const atVertex = (index: number) => [points[index]![0]!, points[index]![1]!, points[index]![2]!] as const;
  if (time === domain.min) return atVertex(0);
  if (time === domain.max) return atVertex(points.length - 1);
  const requestedEnd = definition.settings?.requestedEndTime;
  const maxSteps = definition.settings?.maxSteps;
  if (typeof requestedEnd !== "number" || typeof maxSteps !== "number" ||
      requestedEnd <= domain.min || !Number.isSafeInteger(maxSteps) || maxSteps < points.length - 1) return null;
  const step = (requestedEnd - domain.min) / maxSteps;
  const at = (time - domain.min) / step;
  const knot = Math.min(points.length - 1, Math.round(at));
  if (time === domain.min + knot * step) return atVertex(knot);
  const i=Math.min(points.length-2,Math.floor(at)), t=at-i;
  return [0,1,2].map(j=>(1-t)*points[i]![j]!+t*points[i+1]![j]!) as [number,number,number];
}

export function timelineRows(project:Math3DProject, temporal:TemporalFieldSourceDocument,
  active:VectorField3DDocument, reference:number, transfers:VerifiedTemporalTransfers, curve?:CurveDocument) {
  const view=active.workspace??defaultVectorField3DWorkspace(active.source);
  const axis=view.selectedLayer==="yz"?0:view.selectedLayer==="xz"?1:2;
  const fixed=view.sliceCoordinates[axis];
  const settings=view.explorer?.differenceView;
  const policy=settings?.analysis??defaultPolicy, channel=settings?.channel??"magnitude";
  const status=projectTemporalFieldSourceStatus(project,temporal,transfers);
  const frames=temporal.source.frames;
  const sources=frames.map(pin=>{
    const d=project.workspace.entries.find(e=>e.expected.id===pin.documentId)?.checkpoint;
    if(d?.format!=="math3d.vector-field3d-document" || d.identity.structuralHash!==pin.structuralHash ||
      d.identity.revision!==pin.revision || (d.source.field.kind==="scientific-bundle")!==(temporal.schemaVersion===3))
      return null;
    if(status.status!=="current") {
      try { if(!verifiedTemporalFrame(d,transfers))return null; } catch{return null;}
    }
    return d;
  });
  const b=sources[reference];
  const events=project.workspace.results.flatMap(r=>
    r.provenance.operation.type==="vector3d.temporal-surface-events" &&
    (r.provenance.operation.parameters.lineage as {temporalId?:string})?.temporalId===temporal.identity.id &&
    projectTemporalSurfaceEventsStatus(project,r,transfers).status==="current" && Array.isArray(r.summary.events)
      ? r.summary.events as unknown as TemporalSurfaceEvent[] : []);
  const path=curve && curve.source.definition.sourceIds?.[0]===temporal.identity.id &&
    projectTemporalPathlineStatus(project,curve,transfers).status==="current" ? curve : null;
  const sample = (document: VectorField3DDocument) =>
    sampleVectorField3DSlice(document, axis, fixed, transfers.get(document.identity.id));
  let baselineSlice: ReturnType<typeof sample> | undefined;
  return frames.map((frame,i)=>{
    const a=sources[i];
    const event=events.find(e=>e.toTime===frame.time && e.fromTime===frames[i-1]?.time);
    const point=path?pathPoint(path,frame.time):null;
    const base={time:frame.time,point,event,source:a,baseline:b};
    try {
      if(!a || !b || !sameTemporalFieldSpace(a,b) || !sameTemporalFieldSpace(active,a) || status.status!=="current" && !/^frame-\d+-(missing|changed|verification-required|verification-failed)$/.test(status.reason??""))
        throw new Error(status.reason??"Missing frame");
      baselineSlice ??= sample(b);
      const delta = fieldExplorerDifferenceSlice(a === b ? baselineSlice : sample(a), baselineSlice, channel);
      const analysis=analyzeDifference(delta,policy,view.clipBounds,view.overlayRegion);
      if(!analysis.summary) throw new Error("No valid samples on selected plane");
      return {...base,summary:analysis.summary,unit:analysis.unit,reason:null};
    } catch(e) { return {...base,summary:null,unit:null,reason:String(e)}; }
  });
}

/** Field-only adapter for time selection. No Journey shell lifecycle or event dispatch. */
export function frameWorkspace(active:VectorField3DDocument,a:VectorField3DDocument,b:VectorField3DDocument,
  point:readonly [number,number,number]|null) {
  if(!sameTemporalFieldSpace(active,a) || !sameTemporalFieldSpace(a,b)) throw new Error("Open a frame in this time source first.");
  if(a.identity.id===b.identity.id) throw new Error("Select different frames.");
  const view=active.workspace??defaultVectorField3DWorkspace(active.source);
  const target=a.workspace??defaultVectorField3DWorkspace(a.source);
  const probe=point??view.probe;
  return reviseVectorField3DWorkspace(a,{...target,selectedLayer:view.selectedLayer==="xz"||view.selectedLayer==="yz"?
    view.selectedLayer:"xy",sliceCoordinates:view.sliceCoordinates,clipBounds:view.clipBounds,
    layout: view.layout, cameraPreset: view.cameraPreset, cameraState: view.cameraState,
    viewZoom: view.viewZoom, viewCenter: view.viewCenter,
    overlayRegion:view.overlayRegion,probe,viewsLinked:false,linkedProbe:probe?{point:probe,
      units:a.source.axes.map(axis=>axis.unit) as [string,string,string]}:null,
    explorer:{...fieldExplorerWorkflow(active),comparisonSource:b.identity,comparisonVisible:true,
      inspectorSection:"analyze",differenceView:{channel:"magnitude",...view.explorer?.differenceView,
        alignment:"native",visible:true}}});
}
