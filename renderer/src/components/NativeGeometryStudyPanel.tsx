import {useState} from "react";
import {prepareSurfaceDocumentDifferential,type SurfaceDocument} from "@math3d/core";
import {nativeGeometryStudyCsv,nativeGeometryStudyJson,nativeStudyMeshMatches,runNativeGeometryStudy,
  type NativeGeometryStudy,type NativeGeometryLevel} from "../surfaceAnalysis/nativeGeometryStudy";
import type {NativeGeometryMeshBinding} from "../projects/nativeGeometryStudyMesh";

const fmt=(x:number|null|undefined)=>x===null||x===undefined?"Unavailable":Number(x.toPrecision(6)).toString();
const download=(filename:string,text:string,contentType:string)=>{
  const url=URL.createObjectURL(new Blob([text],{type:contentType})),a=document.createElement("a");
  try{a.href=url;a.download=filename;a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
};
type Projection="isometric"|"xy"|"xz"|"yz";
const project=(p:readonly number[],view:Projection):readonly[number,number]=>view==="xy"?[p[0]!,p[1]!]:view==="xz"?[p[0]!,p[2]!]:view==="yz"?[p[1]!,p[2]!]:
  [(p[0]!-p[1]!)/Math.SQRT2,(p[0]!+p[1]!)/Math.sqrt(6)-2*p[2]!/Math.sqrt(6)];
function StudyView({study,view,side}:{study:NativeGeometryStudy;view:Projection;side:NativeGeometryLevel}){
  const mesh=study.artifacts.find(a=>a.side===side)?.mesh;if(!mesh)return <p>No qualified mesh artifact to visualize.</p>;
  const points=Array.from({length:mesh.positions.length/3},(_,i)=>[mesh.positions[3*i]!,mesh.positions[3*i+1]!,mesh.positions[3*i+2]!]);
  const path=study.report.geodesic?.trajectory.map(p=>p.position)??[];
  const glyphs=study.report.directions;
  const projected=[...points,...path,...glyphs.map(g=>g.position)].map(p=>project(p,view));
  const minX=Math.min(...projected.map(p=>p[0])),maxX=Math.max(...projected.map(p=>p[0]));
  const minY=Math.min(...projected.map(p=>p[1])),maxY=Math.max(...projected.map(p=>p[1]));
  const span=Math.max(maxX-minX,maxY-minY,1e-12),scale=240/span;
  const toScreen=(p:readonly number[])=>{const [x,y]=project(p,view);return [150+(x-(minX+maxX)/2)*scale,150+(y-(minY+maxY)/2)*scale] as const;};
  const edges=new Set<string>(),segments:string[]=[];
  for(let i=0;i<mesh.indices.length;i+=3)for(const [a,b] of [[mesh.indices[i]!,mesh.indices[i+1]!],[mesh.indices[i+1]!,mesh.indices[i+2]!],[mesh.indices[i+2]!,mesh.indices[i]!]]){
    const key=Math.min(a!,b!)+":"+Math.max(a!,b!);if(edges.has(key))continue;edges.add(key);
    segments.push("M"+toScreen(points[a!]!).join(" ")+"L"+toScreen(points[b!]!).join(" "));
  }
  return <section aria-label="World-coordinate geometry projection">
    <svg viewBox="0 0 300 300" role="img" aria-label="Triangular mesh with geodesic trajectory and native principal-curvature lines" style={{width:"100%",maxWidth:420,display:"block",background:"var(--workspace-section-bg)"}}>
      <path d={segments.join("")} fill="none" stroke="#64748b" strokeOpacity={.5} strokeWidth={.55}/>
      {glyphs.map((g,i)=>g.directions.map((d,k)=>{
        const length=span*.035,minus=toScreen(g.position.map((p,j)=>p-length*d[j]!)),plus=toScreen(g.position.map((p,j)=>p+length*d[j]!));
        return <line key={i+":"+k} x1={minus[0]} y1={minus[1]} x2={plus[0]} y2={plus[1]} stroke={k===0?"#16a34a":"#2563eb"} strokeWidth={1.6}/>;
      }))}
      {path.length>1&&<polyline points={path.map(p=>toScreen(p).join(",")).join(" ")} fill="none" stroke="#e11d48" strokeWidth={2.2}/>}
      {path.length>0&&<circle cx={toScreen(path[0]!)[0]} cy={toScreen(path[0]!)[1]} r={3} fill="#e11d48"/>}
    </svg>
    <small>Wireframe · <span style={{color:"#16a34a"}}>k₁ direction</span> · <span style={{color:"#2563eb"}}>k₂ direction</span> · <span style={{color:"#e11d48"}}>geodesic</span>. Unoriented tangent segments; schematic length, not curvature magnitude. Projected view, not a live 3D scene overlay.</small>
  </section>;
}
export function NativeGeometryStudyPanel({source,context,binding,onPromote,onOpenSurface}:{source:SurfaceDocument|null;context:"Surface"|"Geometry"|"Mesh";
  binding?:NativeGeometryMeshBinding|null;onPromote?:(study:NativeGeometryStudy,side:NativeGeometryLevel)=>void;onOpenSurface?:(source:SurfaceDocument)=>void}){
  const [study,setStudy]=useState<NativeGeometryStudy|null>(null),[error,setError]=useState<string|null>(null),[view,setView]=useState<Projection>("isometric");
  const [side,setSide]=useState<NativeGeometryLevel>(binding?.side??17),[includeGeodesic,setIncludeGeodesic]=useState(true);
  const [duration,setDuration]=useState("1");
  const current=study&&source&&study.report.source.identity.id===source.identity.id&&study.report.source.identity.revision===source.identity.revision&&study.report.source.identity.structuralHash===source.identity.structuralHash?study:null;
  const meshVerified=!!(current&&binding&&nativeStudyMeshMatches(current,binding.source,binding.side,binding.checksum));
  const act=(fn:()=>void)=>{setError(null);try{fn();}catch(e){setError(e instanceof Error?e.message:"Native geometry operation failed.");}};
  const run=()=>act(()=>{
    if(!source||context==="Mesh"&&!binding)throw new TypeError("A current qualified mathematical source is required.");
    const prepared=prepareSurfaceDocumentDifferential(source);if(prepared.status!=="ready")throw new TypeError(prepared.reason);
    const axes=prepared.plan.axes;
    const geodesic=includeGeodesic?{initial:[(axes[0]!.min+axes[0]!.max)/2,(axes[1]!.min+axes[1]!.max)/2] as const,
      velocity:[(axes[0]!.max-axes[0]!.min)*.08,(axes[1]!.max-axes[1]!.min)*.04] as const,duration:Number(duration)}:undefined;
    setStudy(null);
    const result=runNativeGeometryStudy(source,binding?.options??(geodesic?{geodesic}:{}),{deadlineMs:Date.now()+4000});
    setStudy(result);setSide(result.artifacts.find(a=>a.side===(binding?.side??17))?.side??result.artifacts[0]?.side??9);
  });
  return <details data-testid="native-geometry-study" style={{padding:8,border:"1px solid var(--workspace-control-border)",borderRadius:7}}>
    <summary>Native differential geometry study (MK-D07)</summary>
    <div style={{display:"grid",gap:6,overflowWrap:"anywhere"}}>
      {!source?<p>{context==="Mesh"?"No current D07 source correspondence. Imported, edited or stale meshes are not matched by proximity.":context==="Geometry"?"Select a supported procedural plane, sphere, cylinder or torus with a qualified world chart.":"Open an editable expression-backed parametric Surface."}</p>:<>
        <strong>{source.metadata.title}</strong><small>Source revision {source.identity.revision} · {source.identity.structuralHash}</small>
        {context==="Geometry"&&<small>Verified smooth primitive world chart; caps, seams, sharp edges and constructed objects are excluded.</small>}
        {binding&&<small>Saved Mesh checksum {binding.checksum} · original report {binding.reportHash}</small>}
        {!binding&&<label><input type="checkbox" checked={includeGeodesic} onChange={e=>{setIncludeGeodesic(e.target.checked);setStudy(null);}}/> Include geodesic from chart midpoint</label>}
        {!binding&&includeGeodesic&&<label>Affine duration <input type="number" step=".1" min=".1" max="100" value={duration} onChange={e=>{setDuration(e.target.value);setStudy(null);}}/></label>}
        {!binding&&includeGeodesic&&<small>Initial parameter velocities: 8% of u span and 4% of v span per time unit. Local IVP, no shortest-path claim.</small>}
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <button type="button" disabled={context==="Mesh"&&!binding} onClick={run}>{binding?"Verify saved Mesh":"Run 9 → 17 → 33 study"}</button>
          {onOpenSurface&&<button type="button" onClick={()=>act(()=>onOpenSurface(source))}>Open native chart in Surface</button>}
        </div>
      </>}
      {error&&<p role="alert">{error}</p>}
      {study&&!current&&<p role="status">Source changed. Recompute the study.</p>}
      {current&&<section aria-label="Native geometry scientific report">
        <p role="status">{current.report.status} · {current.report.reason} · {current.report.evaluations} evaluations</p>
        {binding&&<p role="status">{meshVerified?"Exact saved Mesh checksum reproduced.":"Saved Mesh checksum not reproduced; comparison is not verified."} {current.reportHash===binding.reportHash?"Original report hash reproduced.":"Original report hash differs; only matching mesh bytes may be qualified."}</p>}
        <table aria-label="Common qualified interior UV curvature errors" style={{width:"100%",fontVariantNumeric:"tabular-nums",fontSize:"0.86em"}}>
          <thead><tr><th>Grid</th><th>Compared</th><th>Common K RMSE</th><th>Common H RMSE</th></tr></thead>
          <tbody>{current.report.levels.map(l=><tr key={l.side}><td>{l.side}²</td><td>{l.compared}/{l.expectedInterior}</td><td>{fmt(l.commonK?.rmse)}</td><td>{fmt(l.commonH?.rmse)}</td></tr>)}</tbody>
        </table>
        <small>{current.report.commonSamples} shared qualified UV samples; lower RMSE is evidence, not proof of convergence. K/H use aligned discrete minus native values.</small>
        <div><label>Grid <select value={side} onChange={e=>setSide(Number(e.target.value) as NativeGeometryLevel)}>{current.artifacts.map(a=><option key={a.side} value={a.side}>{a.side}²</option>)}</select></label>
          <label>Projection <select value={view} onChange={e=>setView(e.target.value as Projection)}><option value="isometric">Isometric</option><option value="xy">XY</option><option value="xz">XZ</option><option value="yz">YZ</option></select></label></div>
        <StudyView study={current} side={side} view={view}/>
        <p>{current.report.directions.length} qualified principal direction pairs · {current.report.directionStatus}. Umbilics and unqualified vertices withheld.</p>
        {current.report.geodesic&&<p>Geodesic: {current.report.geodesic.status} · {current.report.geodesic.reason} · {current.report.geodesic.trajectory.length} accepted points · relative speed drift {fmt(current.report.geodesic.maxRelativeSpeedDrift)}</p>}
        <small>Report hash {current.reportHash} · open chart, no seam welding</small>
        <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
          <button type="button" onClick={()=>act(()=>download("math3d-native-geometry-study.json",nativeGeometryStudyJson(current),"application/json"))}>Export report JSON</button>
          <button type="button" onClick={()=>act(()=>download("math3d-native-geometry-study.csv",nativeGeometryStudyCsv(current),"text/csv"))}>Export samples CSV</button>
          {onPromote&&current.artifacts.some(a=>a.side===side)&&<button type="button" onClick={()=>act(()=>onPromote(current,side))}>Save study mesh to Project</button>}
        </div>
      </section>}
    </div>
  </details>;
}
