import {useEffect,useMemo,useState} from "react";
import {defaultVectorField3DWorkspace, type CurveDocument,type Math3DProject,
  type TemporalFieldSourceDocument,type VectorField3DDocument,type VerifiedVectorFieldTransfer} from "@math3d/core";
import {loadVerifiedVectorFieldTransfer,SCIENTIFIC_FIELD_REVERIFY_EVENT} from "./loadVerifiedVectorFieldTransfer";
import {frameWorkspace,timelineRows} from "./fieldTimelineModel";

export function FieldTimeline({project,temporal,active,onShowPair}:{project:Math3DProject;
  temporal:TemporalFieldSourceDocument;active:VectorField3DDocument;onShowPair?:(a:VectorField3DDocument)=>void}) {
  const [reference,setReference]=useState(0);
  const [pathId,setPathId]=useState("");
  const [error,setError]=useState("");
  const frames=temporal.source.frames;
  const [ready,setReady]=useState<{key:string;transfers:Map<string,VerifiedVectorFieldTransfer>}>();
  const key=JSON.stringify([project.identity,temporal.identity]);
  useEffect(()=>{
    let epoch=0;
    const load=async()=>{
      const run=++epoch;
      setReady(undefined);
      const transfers=new Map<string,VerifiedVectorFieldTransfer>();
      for(const pin of frames){
        const d=project.workspace.entries.find(e=>e.expected.id===pin.documentId)?.checkpoint;
        if(d?.format==="math3d.vector-field3d-document" && d.source.field.kind==="scientific-bundle"){
          try {transfers.set(pin.documentId,await loadVerifiedVectorFieldTransfer(d,undefined,{project}));}
          catch { /* Missing transfers remain explicit gaps. */ }
          if(run!==epoch)return;
        }
      }
      if(run===epoch)setReady({key,transfers});
    };
    void load();
    window.addEventListener("focus",load);
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT,load);
    return ()=>{epoch++;window.removeEventListener("focus",load);
      window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT,load);};
  },[key]);
  const paths=project.workspace.entries.flatMap(e=>e.checkpoint.format==="math3d.curve-document" &&
    e.checkpoint.source.definition.familyId==="vector3d.temporal-pathline" &&
    e.checkpoint.source.definition.sourceIds?.[0]===temporal.identity.id?[e.checkpoint as CurveDocument]:[]);
  const rows=useMemo(()=>ready?.key===key ? timelineRows(project,temporal,active,reference,
    ready.transfers,paths.find(p=>p.identity.id===pathId)):[],[key,ready,active,reference,pathId]);
  const view=active.workspace??defaultVectorField3DWorkspace(active.source);
  const settings=view.explorer?.differenceView;
  const unit=temporal.source.timeAxis.unit;
  const tx=(t:number)=>10+240*(t-frames[0]!.time)/(frames.at(-1)!.time-frames[0]!.time);
  return <fieldset data-testid="fex-timeline"><legend>Frame comparison · exact times</legend>
    <label>Reference B<select value={reference} onChange={e=>setReference(Number(e.target.value))}>
      {frames.map((p,i)=><option key={i} value={i}>{p.time} {unit}</option>)}</select></label>
    <label>Follow saved pathline<select value={pathId} onChange={e=>setPathId(e.target.value)}>
      <option value="">Keep probe fixed</option>
      {paths.map(p=><option key={p.identity.id} value={p.identity.id}>{p.metadata.title}</option>)}</select></label>
    <p>{settings?.analysis?.metric??"absolute"} · {settings?.channel??"magnitude"} · above {settings?.analysis?.threshold??0} {rows.find(r=>r.unit)?.unit}.
      Exact frame fractions on the selected plane. Path positions use the saved polyline at that time.</p>
    {!rows.length?<p role="status">Verifying frames…</p>:<>
      <svg viewBox="0 0 260 104" width="100%" role="img" aria-label="Fraction above threshold versus physical time">
        <path d="M10 4V94H250" stroke="currentColor" fill="none"/>
        {rows.map(r=><g key={r.time}>
          {r.summary?<circle cx={tx(r.time)} cy={94-86*r.summary.exceed/r.summary.count} r={4} fill="#0891b2"/>:
            <text x={tx(r.time)} y={55} fill="currentColor">×</text>}
          {r.event && <path d={`M${tx(r.time)} 4v90`} stroke="#e87921" strokeDasharray="3 3"/>}
        </g>)}
      </svg>
      {rows.map((r,i)=><div key={r.time}>
        <button type="button" disabled={!onShowPair||!r.summary||i===reference||!!pathId&&!r.point}
          onClick={()=>{try{setError("");onShowPair?.(frameWorkspace(active,r.source!,r.baseline!,r.point));}
            catch(e){setError(String(e));}}}>A at {r.time} {unit}</button>
        {r.summary?` ${r.summary.exceed}/${r.summary.count}`:" Gap · "+r.reason}
        {pathId && <p>{r.point?"Probe "+r.point.map(n=>n.toPrecision(4)).join(", "):"Path unavailable"}</p>}
        {r.event && <p>{r.event.fromTime}–{r.event.toTime} {unit} · {r.event.kind} · no surface correspondence inferred</p>}
      </div>)}
    </>}
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
