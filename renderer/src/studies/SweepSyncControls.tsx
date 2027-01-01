import { useEffect, useMemo, useRef, useState } from "react";
import type { Graph2DDocument, Graph2DSelection } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { groupClock } from "../journeys/syncGroup";
import type { ScientificPick } from "../journeys/liveSelection";
import { pointTableStore } from "../graph2d/pointTableStore";
import { profileCursor, selectedProfile, type LinkedProfile } from "./studyProfile";
import { readSweepGroup, sweepGroupStorageKey } from "./sweepSyncProject";

type Props={
  project:string; mode:"mesh"|"graphs"|"curves"; definition:CanonicalCurveDefinition;
  sweepRevision?:string; face:number; fraction:number; document:Graph2DDocument;
  setFace:(face:number)=>void; setFraction:(fraction:number)=>void; setGraph:(pick:Graph2DSelection)=>void;
  openMesh:(mesh:SurfaceMeshData)=>void; plot:(profile:LinkedProfile)=>void;
};
type SweepPick=Extract<ScientificPick,{kind:"face"|"station"}>;
function load(key:string){try{return localStorage.getItem(key);}catch{return null;}}
export function SweepSyncControls(props:Props){
  const key=sweepGroupStorageKey(props.project);
  const [raw,setRaw]=useState(()=>load(key));
  useEffect(()=>{
    const refresh=()=>setRaw(load(key));
    const onStorage=(e:StorageEvent)=>{if(e.key===key)refresh();};
    window.addEventListener("storage",onStorage);
    window.addEventListener("math3d:sweep-group",refresh);
    return ()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("math3d:sweep-group",refresh);};
  },[key]);
  const group=useMemo(()=>{
    try{return raw ? readSweepGroup(raw,props.project,props.definition) : null;}catch{return null;}
  },[raw,props.project,props.definition]);
  if (group) return <Group key={group.id + ":" + props.mode} group={group} {...props}/>;
  return raw ? <p role="status">Reopen the group’s source Curve to link this workspace.</p> : null;
}
function Group(props:Props & {group:ReturnType<typeof readSweepGroup>}){
  const {group,mode,definition}=props;
  const flag=sweepGroupStorageKey(group.id)+"/"+mode;
  const recent=sweepGroupStorageKey(group.id)+"/selection";
  const [enabled,enable]=useState(()=>load(flag)==="linked");
  const [sender]=useState(()=>crypto.randomUUID());
  const [notice,setNotice]=useState("");
  const link=selectedProfile(props.document);
  const cursor=useMemo(()=>link?.axes?.x==="Exact sweep parameter" && link.source==="Curves" &&
    link.sourceId===definition.identity.curveId && link.sourceRevision===definition.identity.curveRevision
    ? profileCursor(props.document,link,definition.fingerprint,pointTableStore) : null,
    [link,props.document,definition]);
  const table=useMemo(()=>cursor && !("error" in cursor) && cursor.rows.length===group.rows.length &&
    cursor.rows.every((row,i)=>row.x===group.rows[i].parameter && row.y===group.rows[i].angle &&
      group.byFraction.get(link!.locations[i]!)?.parameter===row.x) ? cursor : null,[cursor,group,link]);
  const ready=mode==="mesh" ? props.sweepRevision===group.revision : mode==="graphs" ? !!table : true;
  const station=mode==="mesh" ? null : group.byFraction.get(mode==="graphs" ? table?.location ?? -1 : props.fraction)?.parameter ?? null;
  const local=mode==="mesh" ? props.face : station;
  const latest=useRef({props,table,ready});
  latest.current={props,table,ready};
  const socket=useRef<BroadcastChannel|null>(null);
  const applied=useRef<number|null>(null);
  const last=useRef<number|null>(local);
  const clock=useMemo(()=>groupClock(group.revision,sender,(value):value is SweepPick=>{
    const p=value as SweepPick | null;
    return p?.kind==="station" ? group.byParameter.has(p.parameter) :
      p?.kind==="face" && group.stations(p.index).some(s=>group.byParameter.has(s.parameter));
  }),[group,sender]);
  useEffect(()=>{
    if(!enabled || !ready || typeof BroadcastChannel==="undefined")return;
    const channel=new BroadcastChannel("math3d.sweep-sync.v1."+group.id);
    socket.current=channel;
    function receive(data:unknown, rejoin=false){
      const pick=(clock.receive(data) ?? (rejoin ? clock.latest()?.pick : null)) as SweepPick|null;
      if(!pick || !latest.current.ready)return;
      const p=latest.current.props;
      const selected=pick.kind==="face" ? group.stations(pick.index).find(s=>group.byParameter.has(s.parameter)) :
        group.stations(group.byParameter.get(pick.parameter)!.face).find(s=>s.parameter===pick.parameter);
      if(!selected)return;
      const face=pick.kind==="face" ? pick.index : group.byParameter.get(pick.parameter)!.face;
      applied.current = mode==="mesh" ? face : selected.parameter;
      if(mode==="mesh"){p.setFace(face);}
      else if(mode==="curves"){p.setFraction(selected.fraction);}
      else {
        const c=latest.current.table;
        const row=c?.selection(c.rows.findIndex(r=>r.x===selected.parameter));
        if(row)p.setGraph(row);
      }
      setNotice("Linked t = "+selected.parameter+" · face "+face);
    }
    channel.onmessage=({data})=>receive(data);
    // BroadcastChannel handles live delivery. The storage event reconciles the
    // retained winner when simultaneous writers race to update the checkpoint.
    const resolveStored=(event:StorageEvent)=>{
      if(event.key!==recent || !event.newValue)return;
      try{
        const value=JSON.parse(event.newValue);
        receive(value);
        const winner=clock.latest();
        if(winner && (winner.clock!==value.clock || winner.sender!==value.sender)){
          if(load(recent)===event.newValue)localStorage.setItem(recent,JSON.stringify(winner));
        }
      }catch{ /* Keep the last accepted in-memory selection. */ }
    };
    window.addEventListener("storage",resolveStored);
    try {receive(JSON.parse(load(recent) ?? "null"),true);} catch { /* The Project itself remains available. */ }
    return ()=>{window.removeEventListener("storage",resolveStored);channel.close();socket.current=null;};
  },[clock,group,mode,enabled,ready,recent]);
  function send(){
    if(!socket.current || local===null)return;
    const event=clock.publish(mode==="mesh" ? {kind:"face",index:local} : {kind:"station",parameter:local});
    if(event){
      socket.current.postMessage(event);
      try {localStorage.setItem(recent,JSON.stringify(event));setNotice("Selection shared");}
      catch {setNotice("Selection shared for this session.");}
    }
  }
  useEffect(()=>{
    if(last.current===local)return;
    last.current=local;
    if(local===applied.current){applied.current=null;return;}
    applied.current=null;
    send();
  },[local]);
  const act=(action:()=>void)=>{try{action();}catch(e){setNotice((e as Error).message);}};
  return <section className="study-profile-return sweep-selection-group" aria-label="Scientific synchronization group">
    <strong>Sweep selection group</strong>
    <label><input type="checkbox" checked={enabled} onChange={e=>{
      const next=e.target.checked;enable(next);
      try{localStorage.setItem(flag,next?"linked":"off");}catch{setNotice("Link preference could not be saved.");}
    }}/> Link this workspace</label>
    {mode==="mesh" && !ready && <button onClick={()=>act(()=>props.openMesh(group.mesh))}>Open group sweep</button>}
    {mode==="graphs" && !ready && <button onClick={()=>act(()=>props.plot({
      axis:"Exact sweep parameter",unit:"°",source:"Curves",revisionKey:definition.fingerprint,initial:0,
      x:group.rows.map(r=>r.parameter),locations:group.rows.map(r=>group.stations(r.face).find(s=>s.parameter===r.parameter)!.fraction),
      series:[{label:"Incident Mesh angle",color:"#16877c",values:group.rows.map(r=>r.angle)}],
    }))}>Plot group stations</button>}
    {mode==="mesh" && ready && <label>Group face <input type="number" min={0} max={group.mesh.indices!.length/3-1}
      value={props.face} onChange={e=>{
        const i=e.target.valueAsNumber;if(group.stations(i).length)props.setFace(i);
      }}/></label>}
    {mode==="curves" && <label>Group station <select value={station??""} onChange={e=>{
      if(!e.target.value)return;
      const parameter=Number(e.target.value),row=group.byParameter.get(parameter)!;
      props.setFraction(group.stations(row.face).find(s=>s.parameter===parameter)!.fraction);
    }}><option value="">Off sample</option>{group.rows.map(r=><option key={r.parameter} value={r.parameter}>{r.parameter}</option>)}</select></label>}
    <button disabled={!ready || !enabled || local===null} onClick={send}>Share selection</button>
    {window.appWindow?.openWorkspace && <button onClick={async ()=>{
      try{
        if(!await window.appWindow!.openWorkspace!())setNotice("A workspace window could not be opened.");
      }catch{setNotice("A workspace window could not be opened.");}
    }}>Open workspace window</button>}
    <output>{notice}</output>
  </section>;
}
