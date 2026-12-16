import { useState } from "react";
import { constraintKinds, validateConstraint, type ConstraintKind, type DirectedConstraint, type solveDirectedConstraints } from "../geometry/directedConstraints";
import type { GeometryObject } from "../geometry/proceduralObjects";
import "./GeometryConstraints.css";

type Props = {
  objects:GeometryObject[];
  selected:string|null;
  definitions:DirectedConstraint[];
  solution:ReturnType<typeof solveDirectedConstraints>;
  change:(next:DirectedConstraint[])=>void;
  select:(id:string)=>void;
};
const descriptions:Record<ConstraintKind,string>={
  Coincident:"Align object origins.",
  Parallel:"Parallel local X axes; either direction.",
  Perpendicular:"Perpendicular local X axes.",
  Collinear:"Origins and local X axes on the same line.",
  Coplanar:"Align supporting planes and normals.",
  "Equal length":"Match box or plane width by proportional scaling.",
  "Equal radius":"Match radii of uniformly scaled spheres.",
  Concentric:"Match sphere centres.",
  Tangent:"Sphere tangent to supporting plane or externally tangent to sphere.",
  Symmetric:"Reflect source origin across the mirror object's plane.",
  "Fixed distance":"Maintain distance between origins.",
  "Fixed angle":"Angle between directed local X axes in degrees.",
  "Point on curve":"Place origin at a selected parameter on a constructed curve.",
  "Point on surface":"Place origin at selected surface parameters (sphere, plane or constructed patch).",
  "Fixed radius":"Set world radius of a uniformly scaled sphere.",
  "Point on Z axis":"Project origin onto the source's local Z axis.",
  "Match orientation":"Copy source orientation, including twist.",
};
const statusColor=(s:string)=>s==="Satisfied"?"ok":s==="Redundant"?"muted":s==="Disabled"?"muted":"warn";
const format=(n:number|undefined)=>n===undefined?"—":Number(n.toPrecision(4)).toString();
export function GeometryConstraints({objects,selected,definitions,solution,change,select}:Props) {
  const [kind,setKind]=useState<ConstraintKind>("Coincident");
  const [target,setTarget]=useState("");
  const [source,setSource]=useState("");
  const [mirror,setMirror]=useState("");
  const [value,setValue]=useState("2");
  const [u,setU]=useState(".5");
  const [v,setV]=useState(".5");
  const [side,setSide]=useState<1|-1>(1);
  const [mode,setMode]=useState<DirectedConstraint["mode"]>("drive");
  const [editing,setEditing]=useState<string|null>(null);
  const targetId=objects.some(o=>o.id===target)?target:objects.find(o=>o.id===selected)?.id??objects[0]?.id??"";
  const sources=objects.filter(o=>o.id!==targetId);
  const sourceId=sources.some(o=>o.id===source)?source:sources[0]?.id??"";
  const mirrors=sources.filter(o=>o.id!==sourceId);
  const mirrorId=mirrors.some(o=>o.id===mirror)?mirror:mirrors[0]?.id??"";
  const valueRequired=["Fixed radius","Fixed angle","Fixed distance"].includes(kind);
  const parameterRequired=kind==="Point on curve"||kind==="Point on surface";
  const num=(s:string)=>s.trim()?Number(s):NaN;
  const draft:DirectedConstraint={id:editing??"draft",kind,target:targetId,enabled:true,mode,
    ...(kind!=="Fixed radius"?{source:sourceId}:{}),
    ...(kind==="Symmetric"?{mirror:mirrorId}:{}),
    ...(kind==="Tangent"?{side}:{}),
    ...(valueRequired?{value:num(value)}:{}),
    ...(parameterRequired?{u:num(u)}:{}),
    ...(kind==="Point on surface"?{v:num(v)}:{})};
  const label=(id?:string)=>objects.find(o=>o.id===id)?.name??id??"";
  const picker=(name:string,items:GeometryObject[],id:string,onChange:(id:string)=>void)=>
    <label>{name}<select aria-label={name} value={id} onChange={e=>onChange(e.target.value)}>
      {!items.length&&<option value="">No suitable object</option>}
      {items.map(o=><option key={o.id} value={o.id}>{o.name} · {o.type}</option>)}
    </select></label>;
  const degree=solution.degrees.find(d=>d.id===targetId);
  const startEdit=(d:DirectedConstraint)=>{
    setEditing(d.id);setKind(d.kind);setTarget(d.target);setSource(d.source??"");
    setMirror(d.mirror??"");setValue(String(d.value??2));setU(String(d.u??.5));setV(String(d.v??.5));
    setSide(d.side??1);setMode(d.mode);
  };
  return <details className="geometry-constraints" data-testid="geometry-directed-constraints">
    <summary>Constraints · {definitions.length}</summary>
    <div className="geometry-constraints-body">
      <small>Directed geometry · source drives target. Check only evaluates without moving objects.</small>
      <label>Constraint<select aria-label="Constraint" value={kind} onChange={e=>setKind(e.target.value as ConstraintKind)}>
        {constraintKinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <small>{descriptions[kind]}</small>
      {picker("Target",objects,targetId,setTarget)}
      {kind!=="Fixed radius"&&picker("Source",sources,sourceId,setSource)}
      {kind==="Symmetric"&&picker("Mirror plane",mirrors,mirrorId,setMirror)}
      {valueRequired&&<label>{kind==="Fixed angle"?"Angle (°)":"Value (scene units)"}
        <input type="number" step="any" min={0} value={value} onChange={e=>setValue(e.target.value)}/></label>}
      {parameterRequired&&<label>Parameter {kind==="Point on surface"?"u":"t"}<input type="number" min={0} max={1} step=".01" value={u} onChange={e=>setU(e.target.value)}/></label>}
      {kind==="Point on surface"&&<label>Parameter v<input type="number" min={0} max={1} step=".01" value={v} onChange={e=>setV(e.target.value)}/></label>}
      {kind==="Tangent"&&<label>Plane side<select aria-label="Plane side" value={side} onChange={e=>setSide(Number(e.target.value) as 1|-1)}>
        <option value={1}>Positive normal</option><option value={-1}>Negative normal</option></select></label>}
      <label>Behaviour<select aria-label="Behaviour" value={mode} onChange={e=>setMode(e.target.value as DirectedConstraint["mode"])}>
        <option value="drive">Drive target</option><option value="check">Check only</option></select></label>
      <div className="geometry-constraints-actions">
        <button type="button" disabled={!validateConstraint(draft)} onClick={()=>{
          if(editing) change(definitions.map(d=>d.id===editing?{...draft,enabled:d.enabled}:d));
          else change([...definitions,{...draft,id:crypto.randomUUID()}]);
          setEditing(null);
        }}>{editing?"Update constraint":"Add constraint"}</button>
        {editing&&<button type="button" onClick={()=>setEditing(null)}>Cancel edit</button>}
      </div>
      {degree&&<section className="geometry-constraints-dof">
        <strong>{label(degree.id)} · {degree.remaining===null?"Unresolved DOF":degree.locked?"Locked":degree.remaining===0?"Fully constrained":"Underconstrained"}</strong>
        <span>{degree.remaining===null?"Resolve blocked drivers":degree.remaining+" / 7 remaining"}</span>
        <small>3 position, 3 orientation, 1 proportional scale. Shape parameters are separate.</small>
      </section>}
      {solution.rows.map(r=><article key={r.definition.id}>
        <div className="geometry-constraints-row"><strong>{r.definition.kind}</strong><span className={statusColor(r.state)}>{r.state}</span></div>
        <small>{label(r.definition.target)}{r.definition.source?" ← "+label(r.definition.source):""}{r.definition.mirror?" via "+label(r.definition.mirror):""}</small>
        <small>{r.definition.mode==="drive"?"Drive":"Check"}{r.definition.value!==undefined?" · "+r.definition.value:""}</small>
        <small>Residual {format(r.residual)} u · {format(r.angularResidual)}°</small>
        {r.message&&<small>{r.message}</small>}
        <div className="geometry-constraints-actions">
          <button type="button" onClick={()=>select(r.definition.target)} disabled={!objects.some(o=>o.id===r.definition.target)}>Select</button>
          <button type="button" onClick={()=>startEdit(r.definition)}>Edit</button>
          <button type="button" onClick={()=>change(definitions.map(d=>d.id===r.definition.id?{...d,enabled:!d.enabled}:d))}>{r.definition.enabled?"Disable":"Enable"}</button>
          <button type="button" onClick={()=>change(definitions.filter(d=>d.id!==r.definition.id))}>Remove</button>
        </div>
      </article>)}
    </div>
  </details>;
}
