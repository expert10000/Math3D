import katex from "katex";
import "katex/dist/katex.min.css";
import {useState} from "react";
import {atlasParameters,checkAtlasRepresentation,curveAtlasRegistry,surfaceAtlasRegistry,createCurveAtlasPreset,createSurfaceAtlasCandidateDocument,
  type AtlasEntry,type AtlasMode,type Graph2DPreset,type SurfaceDocument} from "@math3d/core";
import "./atlasCatalogue.css";

function Entry({mode,entry,onOpenCurve,onOpenSurface}:{mode:AtlasMode;entry:AtlasEntry;
  onOpenCurve?:(preset:Graph2DPreset)=>void;onOpenSurface?:(document:SurfaceDocument)=>void}){
  const defaults=()=>Object.fromEntries(Object.entries(atlasParameters(entry)).map(([k,v])=>[k,String(v)]));
  const [values,setValues]=useState(defaults),[index,setIndex]=useState(entry.canonicalRepresentation),[error,setError]=useState("");
  const rep=entry.representations[index]!;
  let p:Readonly<Record<string,number>>={};
  let reason="";
  try{
    if(Object.values(values).some(v=>!v.trim()))throw new TypeError("Enter all parameter values.");
    p=atlasParameters(entry,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Number(v)])));
    const availability=checkAtlasRepresentation(mode,entry,rep,p);
    if(!availability.available)reason=availability.reason;
  }catch(e){reason=(e as Error).message;}
  const launch=()=>{
    setError("");
    try{
      if(mode==="curve")onOpenCurve?.(createCurveAtlasPreset(entry.id,p,index));
      else onOpenSurface?.(createSurfaceAtlasCandidateDocument(entry.id,p,index,globalThis.crypto?.randomUUID?.()??String(Date.now())+"-"+String(Math.random())));
    }catch(e){setError((e as Error).message);}
  };
  return <article className="atlas-catalogue-entry">
    <h3>{entry.name}</h3>
    <p>{entry.geometryNotes}</p>
    <label>Representation <select aria-label="Atlas representation" value={index} onChange={e=>{setIndex(Number(e.target.value));setError("");}}>
      {entry.representations.map((r,i)=><option key={i} value={i}>{r.kind}{i===entry.canonicalRepresentation?" (canonical)":""}</option>)}
    </select></label>
    <div className="atlas-catalogue-formula" aria-label="Mathematical formula" dangerouslySetInnerHTML={{__html:katex.renderToString(rep.latex,{throwOnError:false,trust:false,maxExpand:100,displayMode:true})}}/>
    <dl>{Object.entries(rep.expressions).map(([k,v])=><div key={k}><dt>{k}{k==="F"?" = 0":""}</dt><dd><code>{v}</code></dd></div>)}</dl>
    {Object.keys(entry.parameters).length>0&&<fieldset><legend>Parameters</legend>
      {Object.entries(entry.parameters).map(([k,s])=><label key={k}>{k} <input aria-label={"Atlas parameter "+k} type="number" step={s.type==="integer"?1:"any"} value={values[k]??""}
        onChange={e=>{setValues({...values,[k]:e.target.value});setError("");}}/><small>{s.constraint}</small></label>)}
      <button type="button" onClick={()=>{setValues(defaults());setError("");}}>Reset parameters</button>
      {entry.presets.map(preset=><button type="button" key={preset.name} onClick={()=>{setValues(Object.fromEntries(Object.entries(atlasParameters(entry,preset.values)).map(([k,v])=>[k,String(v)])));setError("");}}>{preset.name}</button>)}
    </fieldset>}
    <p>{entry.domainNotes}</p>
    {rep.plotIntervals&&<ul>{rep.plotIntervals.map((r,i)=><li key={i}>{r.includeMin?"[":"("}{r.min}, {r.max}{r.includeMax?"]":")"}</li>)}</ul>}
    {rep.plotDomain&&<ul>{Object.entries(rep.plotDomain).map(([axis,r])=><li key={axis}>{axis}: {r.includeMin?"[":"("}{r.min}, {r.max}{r.includeMax?"]":")"}{r.periodic?" · periodic reference":""}</li>)}</ul>}
    {entry.topologyNotes&&<p>{entry.topologyNotes}</p>}
    {entry.existingNativeAtlasId&&<small>Existing qualified Atlas recipe: {entry.existingNativeAtlasId}. This entry opens an independent reference chart.</small>}
    {mode==="surface"&&<p><small>Native launch is an open rectangular chart; seam welding and singularity qualification are not asserted.</small></p>}
    <p><a href={entry.source.url} target="_blank" rel="noreferrer">MathCurve reference</a> · {entry.verification.scenarioCount} offline scenario(s)</p>
    <p>{entry.source.relationship}</p>
    {entry.source.formulaReferences?.length ? <ul>{entry.source.formulaReferences.map(url=><li key={url}><a href={url} target="_blank" rel="noreferrer">Formula reference — {new URL(url).hostname}</a></li>)}</ul> : null}
    {reason?<p role="status">Reference only: {reason}</p>:<p role="status">Native formula and domain accepted; full scientific qualification is separate.</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" disabled={!!reason||(mode==="curve"?!onOpenCurve:!onOpenSurface)} onClick={launch}>Open fresh {mode==="curve"?"Graph":"Surface"} copy</button>
  </article>;
}
export function AtlasCataloguePanel({mode,query,onOpenCurve,onOpenSurface}:{mode:AtlasMode;query?:string;
  onOpenCurve?:(preset:Graph2DPreset)=>void;onOpenSurface?:(document:SurfaceDocument)=>void}){
  const registry=mode==="curve"?curveAtlasRegistry:surfaceAtlasRegistry;
  const [search,setSearch]=useState(""),[category,setCategory]=useState("All"),[selected,setSelected]=useState(""),[view,setView]=useState<"definitions"|"source">("definitions"),[language,setLanguage]=useState<"en"|"fr">("en"),[sourceSelected,setSourceSelected]=useState<number>(),[linked,setLinked]=useState<{id:string;query:string}>();
  const filtered=registry.filter(query??search,category),linkedEntry=linked?.query===(query??search)&&category==="All"?registry.get(linked.id):undefined;
  const entries=linkedEntry&&!filtered.some(e=>e.id===linkedEntry.id)?[linkedEntry,...filtered]:filtered,entry=entries.find(e=>e.id===selected)??entries[0];
  const sourceLinks=registry.sourceLinks.filter(r=>r.language===language&&(query??search).trim().toLowerCase().split(/\s+/).every(w=>[r.name,r.status,...r.atlasIds].join(" ").toLowerCase().includes(w)));
  const source=sourceLinks.find(r=>r.id===sourceSelected)??sourceLinks[0];
  return <section className="atlas-catalogue" aria-label={mode==="curve"?"Curve Atlas":"Surface reference atlas"}>
    <h3>{mode==="curve"?"Curve Atlas":"Extended Surface Atlas"}</h3>
    {query===undefined&&<label>Search atlas <input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>}
    <div className="atlas-catalogue-tabs"><button type="button" aria-pressed={view==="definitions"} onClick={()=>setView("definitions")}>Definitions</button>
      <button type="button" aria-pressed={view==="source"} onClick={()=>setView("source")}>Source index</button></div>
    {view==="source"?<>
      {mode==="surface"&&<label>Source language <select value={language} onChange={e=>{setLanguage(e.target.value as "en"|"fr");setSourceSelected(undefined);}}><option value="en">English</option><option value="fr">French</option></select></label>}
      <label>Alphabetical source links ({sourceLinks.length}) <select size={Math.min(10,Math.max(2,sourceLinks.length))} value={source?.id??""} onChange={e=>setSourceSelected(Number(e.target.value))}>
        {sourceLinks.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      {source?<><p><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a> · {source.status.replaceAll("_"," ")}</p>
        {source.atlasIds.length?source.atlasIds.map(id=><button key={id} type="button" onClick={()=>{setSelected(id);setLinked({id,query:query??search});setCategory("All");setView("definitions");}}>{registry.get(id)?.name}</button>):<p>Formula or editorial review pending. No native launch is offered.</p>}</>:<p>No matching references.</p>}
    </>:<>
    <label>Category <select value={category} onChange={e=>setCategory(e.target.value)}>{["All",...new Set(registry.entries.map(e=>e.category))].map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Alphabetical index ({entries.length}/{registry.entries.length}) <select size={Math.min(8,Math.max(2,entries.length))} value={entry?.id??""} onChange={e=>setSelected(e.target.value)}>
      {entries.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
    </select></label>
    {entry?<Entry key={entry.id} mode={mode} entry={entry} onOpenCurve={onOpenCurve} onOpenSurface={onOpenSurface}/>:<p>No matching entries.</p>}</>}
  </section>;
}
