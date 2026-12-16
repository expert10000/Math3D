import { useState } from "react";
import { constraintKinds, validateConstraint, type ConstraintKind, type DirectedConstraint } from "../geometry/directedConstraints";
import { createConstraintAnchor, type ConstraintAnchor } from "../geometry/constraintAnchors";
import { allowedAnchor } from "../geometry/constraintResiduals";
import { restoreConstraintParameters, type ConstraintParameter } from "../geometry/constraintExpressions";
import type { solveGeometryConstraints } from "../geometry/constraintSystem";
import type { Dimension, Resolve } from "../geometry/liveDimensions";
import type { GeometryProbeSelectionDetails } from "../surfacePanelShared";
import type { GeometryObject } from "../geometry/proceduralObjects";
import "./GeometryConstraints.css";

type Props = {
  objects:GeometryObject[];
  selected:string|null;
  definitions:DirectedConstraint[];
  solution:ReturnType<typeof solveGeometryConstraints>;
  change:(next:DirectedConstraint[])=>void;
  select:(id:string)=>void;
  parameters:ConstraintParameter[];
  changeParameters:(next:ConstraintParameter[])=>void;
  dimensions:Dimension[];
  pick:GeometryProbeSelectionDetails|null;
  resolve:Resolve;
  pickMode:(mode:"vertex"|"face"|"edge"|"object")=>void;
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
  "Point on line":"Place a point on a supporting edge or source X axis.",
  "Point on plane":"Place a point on a supporting face or source plane.",
  "Match orientation":"Copy source orientation, including twist.",
};
const statusColor=(s:string)=>s==="Satisfied"?"ok":s==="Redundant"?"muted":s==="Disabled"?"muted":"warn";
const format=(n:number|undefined)=>n===undefined?"—":Number(n.toPrecision(4)).toString();
export function GeometryConstraints({objects,selected,definitions,solution,change,select,parameters,changeParameters,dimensions,pick,resolve,pickMode}:Props) {
  const [kind,setKind]=useState<ConstraintKind>("Coincident");
  const [target,setTarget]=useState("");
  const [source,setSource]=useState("");
  const [mirror,setMirror]=useState("");
  const [value,setValue]=useState("2");
  const [u,setU]=useState(".5");
  const [v,setV]=useState(".5");
  const [side,setSide]=useState<1|-1>(1);
  const [mode,setMode]=useState<DirectedConstraint["mode"]>("drive");
  const [anchors,setAnchors]=useState<Partial<Record<"target"|"source",{id:string;anchor:ConstraintAnchor}>>>({});
  const [expression,setExpression]=useState("");
  const [paramName,setParamName]=useState("");
  const [paramExpression,setParamExpression]=useState("");
  const [pickError,setPickError]=useState("");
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
    ...(valueRequired&&Number.isFinite(num(value))?{value:num(value)}:{}),
    ...(valueRequired&&expression.trim()?{valueExpression:expression.trim()}:{}),
    ...(anchors.target?.id===targetId&&allowedAnchor(kind,"target",anchors.target.anchor.kind)?{targetAnchor:anchors.target.anchor}:{}),
    ...(anchors.source?.id===sourceId&&allowedAnchor(kind,"source",anchors.source.anchor.kind)?{sourceAnchor:anchors.source.anchor}:{}),
    ...(parameterRequired?{u:num(u)}:{}),
    ...(kind==="Point on surface"?{v:num(v)}:{})};
  const label=(id?:string)=>objects.find(o=>o.id===id)?.name??id??"";
  const picker=(name:string,items:GeometryObject[],id:string,onChange:(id:string)=>void)=>
    <label>{name}<select aria-label={name} value={id} onChange={e=>onChange(e.target.value)}>
      {!items.length&&<option value="">No suitable object</option>}
      {items.map(o=><option key={o.id} value={o.id}>{o.name} · {o.type}</option>)}
    </select></label>;
  const anchorEditor=(side:"target"|"source")=>{
    const kinds=(["vertex","edge","face"] as const).filter(k=>allowedAnchor(kind,side,k));
    if(!kinds.length)return null;
    const captured=side==="target"?draft.targetAnchor:draft.sourceAnchor;
    const indices=pick?.mode==="edge"?pick.edgeVertexPair:pick?.mode==="face"&&pick.faceIndex!=null?[pick.faceIndex]:
      pick?.mode==="vertex"&&pick.vertexIndex!=null?[pick.vertexIndex]:null;
    const object=objects.find(o=>o.id===pick?.meshKey);
    const canPick=!!(object&&pick&&!pick.stale&&indices&&kinds.includes(pick.mode as ConstraintAnchor["kind"])&&
      object.id!==(side==="target"?sourceId:targetId));
    return <section><small>{side==="target"?"Target":"Source"} reference: {captured?captured.kind+" ["+captured.indices.join(", ")+"]":"Object frame"}</small>
      <div className="geometry-constraints-actions">
        {kinds.map(k=><button type="button" key={k} onClick={()=>pickMode(k)}>Pick {k}</button>)}
        <button type="button" disabled={!canPick} onClick={()=>{
          if(!object||!pick||!indices)return;
          try {
            const item=resolve(object.id);
            if(!item)throw Error("Selected mesh is unavailable.");
            const anchor=createConstraintAnchor(object,pick.mode as ConstraintAnchor["kind"],indices,item.mesh);
            if(side==="target")setTarget(object.id);else setSource(object.id);
            setAnchors(old=>({...old,[side]:{id:object.id,anchor}}));if(mode==="drive")setMode("solve");
            setPickError("");
          }catch(e){setPickError(e instanceof Error?e.message:"Cannot capture reference.");}
        }}>Use {side} selection</button>
        {captured&&<button type="button" onClick={()=>setAnchors(old=>({...old,[side]:undefined}))}>Use object frame</button>}
      </div>
    </section>;
  };
  const nextParams=[...parameters.filter(p=>p.name!==paramName.trim()),{name:paramName.trim(),expression:paramExpression.trim()}];
  const validParam=restoreConstraintParameters(nextParams).length===nextParams.length&&!dimensions.some(d=>d.id===paramName.trim());
  const degree=solution.degrees.find(d=>d.id===targetId);
  const startEdit=(d:DirectedConstraint)=>{
    setEditing(d.id);setKind(d.kind);setTarget(d.target);setSource(d.source??"");
    setMirror(d.mirror??"");setValue(String(d.value??2));setU(String(d.u??.5));setV(String(d.v??.5));
    setSide(d.side??1);setMode(d.mode);setExpression(d.valueExpression??"");
    setAnchors({target:d.targetAnchor?{id:d.target,anchor:d.targetAnchor}:undefined,source:d.sourceAnchor&&d.source?{id:d.source,anchor:d.sourceAnchor}:undefined});
  };
  return <details className="geometry-constraints" data-testid="geometry-directed-constraints">
    <summary>Constraints · {definitions.length}</summary>
    <div className="geometry-constraints-body">
      <small>Drive uses a directed recipe. Solve together adjusts movable targets jointly; source-only objects are references. Check never moves objects.</small>
      <label>Constraint<select aria-label="Constraint" value={kind} onChange={e=>{const k=e.target.value as ConstraintKind;setKind(k);setAnchors({});if((k==="Point on line"||k==="Point on plane")&&mode==="drive")setMode("solve");}}>
        {constraintKinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <small>{descriptions[kind]}</small>
      {picker("Target",objects,targetId,setTarget)}
      {kind!=="Fixed radius"&&picker("Source",sources,sourceId,setSource)}
      {anchorEditor("target")}
      {kind!=="Fixed radius"&&anchorEditor("source")}
      {pickError&&<small role="alert">{pickError}</small>}
      {kind==="Symmetric"&&picker("Mirror plane",mirrors,mirrorId,setMirror)}
      {valueRequired&&<label>{kind==="Fixed angle"?"Angle (°)":"Value (scene units)"}
        <input type="number" step="any" min={0} value={value} onChange={e=>setValue(e.target.value)}/></label>}
      {valueRequired&&<label>Value expression (optional)<input aria-label="Value expression" placeholder="e.g. 2 * a" value={expression} onChange={e=>setExpression(e.target.value)}/></label>}
      {parameterRequired&&<label>Parameter {kind==="Point on surface"?"u":"t"}<input type="number" min={0} max={1} step=".01" value={u} onChange={e=>setU(e.target.value)}/></label>}
      {kind==="Point on surface"&&<label>Parameter v<input type="number" min={0} max={1} step=".01" value={v} onChange={e=>setV(e.target.value)}/></label>}
      {kind==="Tangent"&&<label>Plane side<select aria-label="Plane side" value={side} onChange={e=>setSide(Number(e.target.value) as 1|-1)}>
        <option value={1}>Positive normal</option><option value={-1}>Negative normal</option></select></label>}
      <label>Behaviour<select aria-label="Behaviour" value={mode} onChange={e=>setMode(e.target.value as DirectedConstraint["mode"])}>
        <option value="drive" disabled={!!draft.targetAnchor||!!draft.sourceAnchor||kind==="Point on line"||kind==="Point on plane"}>Drive target</option><option value="solve">Solve together</option><option value="check">Check only</option></select></label>
      <div className="geometry-constraints-actions">
        <button type="button" disabled={!validateConstraint(draft)} onClick={()=>{
          if(editing) change(definitions.map(d=>d.id===editing?{...draft,enabled:d.enabled,showMarker:d.showMarker}:d));
          else change([...definitions,{...draft,id:crypto.randomUUID()}]);
          setEditing(null);pickMode("object");
        }}>{editing?"Update constraint":"Add constraint"}</button>
        {editing&&<button type="button" onClick={()=>setEditing(null)}>Cancel edit</button>}
      </div>
      {degree&&<section className="geometry-constraints-dof">
        <strong>{label(degree.id)} · {degree.remaining===null?"Unresolved DOF":degree.locked?"Locked":degree.remaining===0?"Fully constrained":"Underconstrained"}</strong>
        <span>{degree.remaining===null?"Resolve unavailable or conflicting constraints":degree.remaining+" / 7 remaining"}</span>
        <small>3 position, 3 orientation, 1 proportional scale. Shape parameters are separate.</small>
      </section>}
      <section>
        <strong>Parameters</strong>
        <label>Name<input aria-label="Parameter name" value={paramName} onChange={e=>setParamName(e.target.value)}/></label>
        <label>Expression<input aria-label="Parameter expression" value={paramExpression} onChange={e=>setParamExpression(e.target.value)}/></label>
        <button type="button" disabled={!validParam} onClick={()=>{changeParameters(nextParams);setParamName("");setParamExpression("");}}>{parameters.some(p=>p.name===paramName.trim())?"Update parameter":"Add parameter"}</button>
        {dimensions.length>0&&<small>Measurement symbols: {dimensions.map(d=>d.id).join(", ")}. Driven-target feedback is not supported.</small>}
        {solution.parameters.map(p=><article key={p.parameter.name}><strong>{p.parameter.name} = {format(p.value)}</strong>
          <small>{p.parameter.expression}{p.error?" · "+p.error:""}</small>
          <button type="button" onClick={()=>{setParamName(p.parameter.name);setParamExpression(p.parameter.expression);}}>Edit parameter</button>
          <button type="button" onClick={()=>changeParameters(parameters.filter(q=>q.name!==p.parameter.name))}>Remove parameter</button>
        </article>)}
      </section>
      {solution.components.map((c,i)=><section className="geometry-constraints-dof" key={c.ids.join(",")}>
        <strong>System {i+1} · {c.converged?"Solved":"Unresolved"}</strong>
        <span>Rank {c.rank??"—"} / {c.variables} · {c.remaining??"—"} remaining DOF · {c.iterations} iterations</span>
        <small>{c.message}</small>
      </section>)}
      {solution.rows.map(r=><article key={r.definition.id}>
        <div className="geometry-constraints-row"><strong>{r.definition.kind}</strong><span className={statusColor(r.state)}>{r.state}</span></div>
        <small>{label(r.definition.target)}{r.definition.source?" ← "+label(r.definition.source):""}{r.definition.mirror?" via "+label(r.definition.mirror):""}</small>
        <small>{r.definition.mode==="drive"?"Drive":r.definition.mode==="solve"?"Solve":"Check"}{r.definition.valueExpression?" · "+r.definition.valueExpression+" = "+format(r.evaluatedValue):r.definition.value!==undefined?" · "+r.definition.value:""}</small>
        {(r.definition.targetAnchor||r.definition.sourceAnchor)&&<small>{[r.definition.targetAnchor,r.definition.sourceAnchor].map(a=>a?a.kind+" ["+a.indices.join(", ")+"]":"frame").join(" ← ")}</small>}
        <small>Residual {format(r.residual)} u · {format(r.angularResidual)}°</small>
        {r.message&&<small>{r.message}</small>}
        <div className="geometry-constraints-actions">
          <button type="button" onClick={()=>select(r.definition.target)} disabled={!objects.some(o=>o.id===r.definition.target)}>Select</button>
          <button type="button" onClick={()=>change(definitions.map(d=>d.id===r.definition.id?{...d,showMarker:d.showMarker===false}:d))}>{r.definition.showMarker===false?"Show marker":"Hide marker"}</button>
          <button type="button" onClick={()=>startEdit(r.definition)}>Edit</button>
          <button type="button" onClick={()=>change(definitions.map(d=>d.id===r.definition.id?{...d,enabled:!d.enabled}:d))}>{r.definition.enabled?"Disable":"Enable"}</button>
          <button type="button" onClick={()=>change(definitions.filter(d=>d.id!==r.definition.id))}>Remove</button>
        </div>
      </article>)}
    </div>
  </details>;
}
