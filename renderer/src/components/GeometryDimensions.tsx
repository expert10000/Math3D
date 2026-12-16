import { useState } from "react";
import { lengthTools, tools, topology, type Anchor, type Dimension, type measure, type Reading, type Resolve, type Tool } from "../geometry/liveDimensions";
import type { GeometryProbeSelectionDetails } from "../surfacePanelShared";
import "./GeometryDimensions.css";

type Props = {
  objects: {id:string; name:string}[];
  selected:string|null;
  pick:GeometryProbeSelectionDetails|null;
  resolve:Resolve;
  rows:ReturnType<typeof measure>;
  change:(next:Dimension[])=>void;
  fit:(reading:Reading)=>void;
  mode:(mode:"vertex"|"face"|"edge"|"object")=>void;
};
const kind={P:"vertex",F:"face",E:"edge",O:"object"} as const;
const letters=["A","B"];

export function GeometryDimensions({objects,selected,pick,resolve,rows,change,mode,fit}:Props) {
  const [tool,setTool]=useState<Tool>("Point distance");
  const [slots,setSlots]=useState<Record<number,Anchor>>({});
  const [density,setDensity]=useState("1");
  const [driver,setDriver]=useState("");
  const [name,setName]=useState("");
  const defs=rows.map(r=>r.def);
  const lengths=defs.filter(d=>lengthTools.includes(d.tool));
  const symbol=Array.from({length:defs.length+1},(_,i)=>i?"d"+i:"d").find(id=>!defs.some(d=>d.id===id))!;
  const id=name.trim()||symbol;
  const valid=/^[a-zA-Z]\w{0,31}$/.test(id)&&!defs.some(d=>d.id===id);
  const mass=tool==="Centre of mass"||tool==="Moment of inertia";
  const circle=tool==="Circle by dimension";
  const source=lengths.find(d=>d.id===driver)?.id??lengths[0]?.id;
  const types=tools[tool].split("") as (keyof typeof kind)[];
  const ready=types.every((_,i)=>slots[i]) && valid && (!circle||!!source) &&
    (!mass || (Number.isFinite(Number(density)) && Number(density)>0));
  const describe=(r:Anchor)=>(objects.find(o=>o.id===r.id)?.name??r.id)+(r.indices.length?" ["+r.indices.join(", ")+"]":"");
  const save=()=>{
    if(!ready) return;
    change([...defs,{id,tool,refs:types.map((_,i)=>slots[i]),...(mass?{density:Number(density)}:{}),...(circle?{driver:source}:{})}]);
    setName(""); setSlots({}); mode("object");
  };
  return <details className="geometry-dimensions" data-testid="geometry-live-dimensions">
    <summary>Live measurements · {rows.length}</summary>
    <div>
      <label>Measure or construct
        <select value={tool} onChange={e=>{
          const next=e.target.value as Tool;
          setTool(next); setSlots({});
          mode(kind[tools[next][0] as keyof typeof kind]);
        }}>{Object.keys(tools).map(t=><option key={t}>{t}</option>)}</select>
      </label>
      <small>Pick in the scene, then capture each input. Lines and planes extend beyond the picked edge or face.</small>
      {types.map((t,i)=>{
        const slot=slots[i], expected=kind[t];
        const indices=t==="E"?pick?.edgeVertexPair:t==="F"&&pick?.faceIndex!=null?[pick.faceIndex]:
          t==="P"&&pick?.vertexIndex!=null?[pick.vertexIndex]:null;
        const canPick=t==="O"?!!selected:!!(pick?.meshKey && !pick.stale && pick.mode===expected && indices);
        const capture=(ref:Anchor)=>{
          setSlots({...slots,[i]:ref});
          if(types[i+1]) mode(kind[types[i+1]]);
        };
        return <div key={i}>
          <strong>{letters[i]} · {slot?describe(slot):expected}</strong>
          {(t==="P"||t==="O") && <select aria-label={letters[i]+" object"} value={slot&&!slot.indices.length?slot.id:""}
            onChange={e=>capture({id:e.target.value,indices:[]})}>
            <option disabled value="">{t==="P"?"Choose object origin":"Choose object"}</option>
            {objects.map(o=><option key={o.id} value={o.id}>{o.name} · {o.id}</option>)}
          </select>}
          <button type="button" onClick={()=>mode(expected)}>Pick {expected}</button>
          <button type="button" disabled={!canPick} onClick={()=>{
            if(t==="O"&&selected) capture({id:selected,indices:[]});
            else if(pick?.meshKey&&indices) {
              const item=resolve(pick.meshKey);
              if(item) capture({id:pick.meshKey,indices:[...indices],topology:topology(item.mesh)});
            }
          }}>Use selection as {letters[i]}</button>
          {t==="E"&&slot&&<button type="button" onClick={()=>capture({...slot,indices:[...slot.indices].reverse()})}>Reverse</button>}
        </div>;
      })}
      {mass&&<label>Uniform density (mass units / u³)<input type="number" step="any" min="0" value={density} onChange={e=>setDensity(e.target.value)}/></label>}
      {circle&&<label>XY circle radius<select value={source??""} onChange={e=>setDriver(e.target.value)}>
        {!lengths.length&&<option value="">Measure a length first</option>}
        {lengths.map(d=><option key={d.id}>{d.id}</option>)}</select></label>}
      {tool==="Minimum distance"&&<small>Shortest distance between boundaries.</small>}
      {tool==="Clearance"&&<small>Zero for touching, intersecting or nested solids.</small>}
      <label>Symbol<input placeholder={symbol} value={name} onChange={e=>setName(e.target.value)}/></label>
      {!valid&&<small>Use a unique letter followed by up to 31 letters, digits or underscores.</small>}
      <button type="button" disabled={!ready} onClick={save}>{circle?"Construct circle":"Save measurement"}</button>
      {rows.map(({def,text,reading})=><article key={def.id}>
        <strong>{def.id} = {text}</strong>
        <small>{def.tool} ({def.refs.map(describe).join(", ")}) {def.density?"ρ = "+def.density:""}</small>
        <small>{reading?.method??"Unavailable"}</small>
        <button type="button" onClick={()=>change(defs.map(d=>d===def?{...d,hidden:!d.hidden}:d))}>{def.hidden?"Show":"Hide"}</button>
        {reading && <button type="button" onClick={()=>fit(reading)}>Fit</button>}
        {lengthTools.includes(def.tool)&&<button type="button" onClick={()=>{setTool("Circle by dimension");setDriver(def.id);setSlots({});}}>Use as radius</button>}
        <button type="button" disabled={defs.some(d=>d.driver===def.id)} onClick={()=>change(defs.filter(d=>d!==def))}>Remove</button>
      </article>)}
    </div>
  </details>;
}
