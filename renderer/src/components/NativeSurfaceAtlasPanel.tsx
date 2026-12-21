import {useState} from "react";
import {AtlasCommandPreview} from "./SurfaceWorkflow";
import {ATLAS_SURFACES,ATLAS_METRICS,MATHEMATICAL_SURFACE_ATLAS_URL,MATHEMATICAL_SURFACE_HANDBOOK_URL,atlasReferenceUrl,createAtlasReference,
  createAtlasSurfaceDocument,matchAtlasSurfaceDocument,sampleMathematicalSurfaceAtlas,evaluateMathematicalAtlasPoint,prepareSurfaceDocumentDifferential,
  type AtlasSurfaceId,type AtlasSurfaceReference,type AtlasMetric,type AtlasPoint,type AtlasSurfaceGrid,type AtlasSurfaceSample,type SurfaceDocument} from "@math3d/core";
import {MathematicalSurfaceMetricInspector} from "./MathematicalSurfaceMetricInspector";

type MapField=AtlasMetric|"K error"|"H error";
const fields:readonly MapField[]=[...ATLAS_METRICS,"K error","H error"];
const labels:Record<MapField,string>={K:"Gaussian K",H:"Mean H",k1:"Principal k₁",k2:"Principal k₂",slope:"Slope (°)",gradient:"Height gradient norm",height:"Height",spread:"Principal spread",curvedness:"Curvedness",area:"Area element","K error":"K − analytical K","H error":"H − analytical H"};
const value=(s:AtlasSurfaceSample,f:MapField)=>f==="K error"?s.errors?.K??null:f==="H error"?s.errors?.H??null:s.values[f];
const fmt=(x:number|null|undefined)=>x===null||x===undefined?"Unavailable":Number(x.toPrecision(6)).toString();
const masked=(s:AtlasSurfaceSample)=>s.mask!=="valid"&&s.mask!=="partial";
function ChartMap({grid,field,onSelect}:{grid:AtlasSurfaceGrid;field:MapField;onSelect:(i:number)=>void}){
  const valid=grid.samples.flatMap(s=>{const x=value(s,field);return !masked(s)&&x!==null?[x]:[];});
  let lo=valid.length?Math.min(...valid):0,hi=valid.length?Math.max(...valid):0;
  const signed=["K","H","k1","k2","K error","H error","height"].includes(field);
  if(signed){const m=Math.max(Math.abs(lo),Math.abs(hi));lo=-m;hi=m;}
  const color=(x:number|null)=>{
    if(x===null)return "#64748b";
    if(lo===hi)return "#8bbca9";
    const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
    if(signed){const a=Math.abs(2*t-1);return t<.5?`rgb(${Math.round(244-201*a)},${Math.round(244-131*a)},${Math.round(244-25*a)})`:`rgb(${Math.round(244-35*a)},${Math.round(244-201*a)},${Math.round(244-201*a)})`;}
    return `rgb(${Math.round(32+206*t)},${Math.round(62+120*t)},${Math.round(119-69*t)})`;
  };
  return <section aria-label={labels[field]+" parameter map"} style={{minWidth:0}}>
    <strong>{labels[field]}</strong>
    <svg viewBox={`0 0 ${grid.side} ${grid.side}`} role="img" aria-label={labels[field]+" sampled chart; use the sample selector to navigate"} style={{display:"block",width:"100%",maxWidth:250,aspectRatio:"1"}}>
      {grid.samples.map((s,i)=><rect key={i} x={Math.floor(i/grid.side)} y={grid.side-1-i%grid.side} width={1} height={1}
        fill={masked(s)?(s.mask==="singular"?"#aa3355":s.mask==="not-evaluated"?"#475569":"#a1a1aa"):color(value(s,field))}
        onClick={()=>onSelect(i)}><title>{s.point.map(fmt).join(", ")} · {s.mask} · {fmt(value(s,field))}</title></rect>)}
    </svg>
    <div style={{height:8,background:lo===hi?color(lo):`linear-gradient(to right,${color(lo)},${color((lo+hi)/2)},${color(hi)})`}}/>
    <div style={{display:"flex",justifyContent:"space-between"}}><small>{fmt(lo)}</small><small>{fmt(hi)}</small></div>
    {!valid.length&&<small>No qualified values</small>}
  </section>;
}
export function NativeSurfaceAtlasPanel({initial,current,onOpen,onUpdate,onCapture,showArchitectureLink=true,onInspectArchitecture,initiallyOpen=false}:{initial?:AtlasSurfaceReference;current?:SurfaceDocument|null;
  onOpen:(reference:AtlasSurfaceReference)=>void;onUpdate?:(reference:AtlasSurfaceReference)=>void;onCapture?:(reference:AtlasSurfaceReference,document:SurfaceDocument,grid:AtlasSurfaceGrid)=>void;showArchitectureLink?:boolean;onInspectArchitecture?:()=>void;initiallyOpen?:boolean}){
  const currentMatch=current?matchAtlasSurfaceDocument(current):{status:"unrelated"} as const;
  const seed=initial??(currentMatch.status==="matched"?currentMatch.reference:createAtlasReference("torus"));
  const [id,setId]=useState<AtlasSurfaceId>(seed.surfaceId);
  const [params,setParams]=useState<Record<string,string>>(()=>Object.fromEntries(Object.entries(seed.parameters).map(([k,v])=>[k,String(v)])));
  const [point,setPoint]=useState<string[]>(()=>seed.point?.map(String)??["",""]);
  const [first,setFirst]=useState<MapField>(seed.metric??"K"),[second,setSecond]=useState<MapField>("H");
  const [side,setSide]=useState(17),[error,setError]=useState<string|null>(null);
  const [grid,setGrid]=useState<AtlasSurfaceGrid|null>(null),[sample,setSample]=useState<AtlasSurfaceSample|null>(null),[document,setDocument]=useState<SurfaceDocument|null>(null);
  const [selected,setSelected]=useState<number|null>(null);
  const clear=()=>{setGrid(null);setSample(null);setDocument(null);setSelected(null);setError(null);};
  const reference=()=>{
    const parsed=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,v.trim()?Number(v):NaN]));
    const uv=point.every(v=>v.trim()==="")?undefined:[point[0]?.trim()?Number(point[0]):NaN,point[1]?.trim()?Number(point[1]):NaN] as AtlasPoint;
    return createAtlasReference(id,parsed,uv,first==="K error"?"K":first==="H error"?"H":first);
  };
  const act=(fn:()=>void)=>{setError(null);try{fn();}catch(e){setError(e instanceof Error?e.message:"Atlas operation failed.");}};
  const choose=(newId:AtlasSurfaceId)=>{setId(newId);setParams(Object.fromEntries(Object.entries(ATLAS_SURFACES.find(s=>s.id===newId)!.defaults).map(([k,v])=>[k,String(v)])));setPoint(["",""]);clear();};
  const run=()=>act(()=>{
    const r=reference(),d=current&&currentMatch.status==="matched"&&currentMatch.reference.surfaceId===r.surfaceId&&JSON.stringify(currentMatch.reference.parameters)===JSON.stringify(r.parameters)?current:createAtlasSurfaceDocument(r);setDocument(d);setSelected(null);setSample(null);
    const result=sampleMathematicalSurfaceAtlas(d,side,{maxWork:1000000,maxEvaluations:1024},{deadlineMs:Date.now()+2000});
    setGrid(result);if(r.point)setSample(evaluateMathematicalAtlasPoint(d,r.point,{maxWork:100000},{deadlineMs:Date.now()+1000}));
  });
  const select=(index:number)=>{
    if(!grid)return;const s=grid.samples[index];if(!s)return;
    setSelected(index);setSample(s);setPoint(s.point.map(String));
  };
  let link:string|null=null;try{link=atlasReferenceUrl(reference());}catch{/* incomplete editable controls */}
  const plan=document?prepareSurfaceDocumentDifferential(document):null;
  return <details data-testid="native-surface-atlas" open={initiallyOpen?true:undefined} style={{padding:8,border:"1px solid var(--workspace-control-border)",borderRadius:7}}>
    <summary>Surface Atlas · native geometry (MK-D06)</summary>
    <div style={{display:"grid",gap:6,overflowWrap:"anywhere"}}>
      <div style={{display:"flex",gap:10,flexWrap:"wrap"}}><a href={MATHEMATICAL_SURFACE_ATLAS_URL} target="_blank" rel="noreferrer">Public Atlas</a>
        <a href={MATHEMATICAL_SURFACE_HANDBOOK_URL} target="_blank" rel="noreferrer">Surface Handbook</a></div>
      {currentMatch.status!=="unrelated"&&<p role="status">{currentMatch.status==="matched"?"Current Surface matches its Atlas reference.":"Current Surface was edited; its original analytical reference is not qualified for the modified source."}</p>}
      <label>Reference surface <select aria-label="Reference surface" value={id} onChange={e=>choose(e.target.value as AtlasSurfaceId)}>{ATLAS_SURFACES.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{Object.entries(params).map(([k,v])=><label key={k}>{k} <input aria-label={"Atlas parameter "+k} type="number" step="any" value={v} style={{width:78}}
        onChange={e=>{setParams(old=>({...old,[k]:e.target.value}));setPoint(["",""]);clear();}}/></label>)}</div>
      <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{["u","v"].map((k,i)=><label key={k}>Probe {k} <input aria-label={"Atlas probe "+k} type="number" step="any" value={point[i]} style={{width:85}}
        onChange={e=>{setPoint(old=>old.map((x,j)=>j===i?e.target.value:x));setSample(null);setSelected(null);}}/></label>)}</div>
      <AtlasCommandPreview reference={reference}/>
      <small>Leave both probe coordinates blank to open at the chart midpoint. Native maps use open parameter charts; periodic identifications are recorded, not welded.</small>
      <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
        <label>Map A <select aria-label="Map A" value={first} onChange={e=>setFirst(e.target.value as MapField)}>{fields.map(f=><option key={f} value={f}>{labels[f]}</option>)}</select></label>
        <label>Map B <select aria-label="Map B" value={second} onChange={e=>setSecond(e.target.value as MapField)}>{fields.map(f=><option key={f} value={f}>{labels[f]}</option>)}</select></label>
        <label>Grid <select aria-label="Grid" value={side} onChange={e=>{setSide(Number(e.target.value));clear();}}>{[9,17,25,31].map(n=><option key={n}>{n}</option>)}</select></label>
      </div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        <button type="button" onClick={run}>Compute native maps</button>
        <button type="button" onClick={()=>act(()=>onOpen(reference()))}>Open editable Surface</button>
        {currentMatch.status==="matched"&&currentMatch.reference.surfaceId===id&&onUpdate&&<button type="button" onClick={()=>act(()=>onUpdate(reference()))}>Apply parameters to current Surface</button>}
        {showArchitectureLink&&<button type="button" onClick={()=>act(()=>{const atlas=reference();onInspectArchitecture?.();window.dispatchEvent(new CustomEvent("math3d:open-architecture",{detail:{atlas}}));})}>Inspect curvature capability</button>}
        {link&&<a href={link} target="_blank" rel="noreferrer">Share versioned reference</a>}
      </div>
      {error&&<p role="alert">{error}</p>}
      {grid&&<section aria-label="Native Atlas result" data-testid="native-surface-atlas-result">
        {onCapture&&document&&["completed","partial"].includes(grid.status)&&<button type="button" onClick={()=>act(()=>onCapture(reference(),document,grid))}>Create curvature evidence Workbook</button>}
        <p role="status">{grid.status} · {grid.samples.filter(s=>s.mask==="valid").length}/{grid.samples.length} fully qualified · {grid.evaluations} evaluations</p>
        <small>Source revision {grid.source.revision} · {grid.source.structuralHash}</small>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
          <ChartMap grid={grid} field={first} onSelect={select}/><ChartMap grid={grid} field={second} onSelect={select}/>
        </div>
        <small>Gray: chart degeneracy/unqualified; rose: singular; dark gray: not evaluated. Independent scales; do not compare colors across different units.</small>
        <p>Analytical K/H: {grid.analytical.consistent===null?"Unavailable":grid.analytical.consistent?"Consistent within tolerance":"Disagreement"} · {grid.analytical.compared} compared · max |ΔK| {fmt(grid.analytical.maxK)} · max |ΔH| {fmt(grid.analytical.maxH)} · RMSE K/H {fmt(grid.analytical.rmseK)} / {fmt(grid.analytical.rmseH)}</p>
        <label>Inspect sample <select aria-label="Inspect sample" value={selected??""} onChange={e=>{if(e.target.value!=="")select(Number(e.target.value));}}><option value="">Select a point</option>{grid.samples.map((s,i)=><option key={i} value={i}>{s.point.map(fmt).join(", ")} · {s.mask}</option>)}</select></label>
      </section>}
      {sample&&<section data-testid="native-atlas-point"><p>{sample.point.map(fmt).join(", ")} · {sample.mask}</p>
        <div>{ATLAS_METRICS.map(k=><span key={k} style={{marginRight:8}}>{k} = {fmt(sample.values[k])}</span>)}</div>
        {sample.expected&&<div>Analytical K/H: {fmt(sample.expected.K)} / {fmt(sample.expected.H)}</div>}
        {sample.differential&&!masked(sample)&&plan?.status==="ready"&&<MathematicalSurfaceMetricInspector differential={sample.differential} axes={["u","v"]}
          sourceOrientationSign={sample.metric?.orientation.sign} plan={plan.plan}/>}
      </section>}
    </div>
  </details>;
}
export function NativeSurfaceAtlasLaunchDialog({reference,error,onClose,onOpen}:{reference?:AtlasSurfaceReference;error?:string;onClose:()=>void;onOpen:(r:AtlasSurfaceReference)=>void}){
  return <div role="dialog" aria-label="Open Surface Atlas reference" aria-modal="true" data-testid="native-atlas-launch-dialog"
    style={{position:"fixed",inset:0,zIndex:3000,display:"grid",placeItems:"center",padding:16,background:"rgba(15,23,42,.55)"}}>
    <div style={{width:"min(680px,100%)",maxHeight:"90vh",overflow:"auto",padding:16,borderRadius:10,background:"var(--workspace-section-bg)",color:"var(--workspace-control-text)"}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:10}}><strong>Open Surface Atlas reference</strong><button type="button" onClick={onClose}>Cancel</button></div>
      <p>Review the reference before opening a new editable Surface. Existing saved Projects are not overwritten.</p>
      {error?<p role="alert">{error}</p>:reference&&<NativeSurfaceAtlasPanel initial={reference} initiallyOpen onOpen={onOpen} onInspectArchitecture={onClose}/>}
    </div>
  </div>;
}
