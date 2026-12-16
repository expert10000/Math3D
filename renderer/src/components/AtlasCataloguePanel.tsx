import katex from "katex";
import "katex/dist/katex.min.css";
import {useMemo,useState} from "react";
import {atlasParameters,checkAtlasRepresentation,curveAtlasRegistry,surfaceAtlasRegistry,createCurveAtlasPreset,createSurfaceAtlasCandidateDocument,
  checkAtlasImplicitSurface,createAtlasImplicitSurfaceDocument,atlasImplicitEditorSeed,atlasRequiresAdaptivePreview,probeAtlasImplicitSurface,certifyAtlasQuadraticSingularity,certifyAtlasPolynomialSingularities,solveAtlasImplicitGeodesic,createAtlasCostaPeriodMesh,atlasRiemannPeriod,createConstructedCurveAtlasPreset,constructNativeSurface,
  type AtlasImplicitProbe,type AtlasPoint3,type CurveConstruction,type SurfaceConstruction,type AtlasEntry,type AtlasMode,type Graph2DPreset,type SurfaceDocument} from "@math3d/core";
import "./atlasCatalogue.css";
import {extractAtlasImplicitMesh,extractAdaptiveAtlasImplicitMesh,canExtractAdaptiveAtlasMesh} from "../surfaceAnalysis/atlasImplicitMesh";
import {analyzeAtlasMeshTopology,atlasMeshEdgePath} from "../surfaceAnalysis/atlasMeshTopology";
import {sampleAtlasCurvatureField,studyAtlasImplicitResolution,atlasSurfaceStudyReport,type AtlasCurvatureSample} from "../surfaceAnalysis/atlasSurfaceStudy";
import AtlasImplicit3D from "./AtlasImplicit3D";
import {atlasImplicitPreviewEvidence,restoreAtlasImplicitPreview,exportAtlasImplicitObj,ATLAS_PREVIEW_RECEIPT_MAX_BYTES,type AtlasPreviewSettings} from "../surfaceAnalysis/atlasImplicitEvidence";
import {extractAtlasMixedHeightMesh,qualifiesAtlasMixedHeight} from "../surfaceAnalysis/atlasMixedHeightMesh";
import {exportAtlasStudyProject,restoreAtlasStudyProject,type AtlasStudyState} from "../surfaceAnalysis/atlasStudyProject";
import type {AdaptiveMask} from "../surfaceAnalysis/atlasImplicitMesh";
const emptyMasks:readonly AdaptiveMask[]=[];
const download=(name:string,content:string,type:string)=>{
  const url=URL.createObjectURL(new Blob([content],{type})),a=window.document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const freshKey=()=>globalThis.crypto?.randomUUID?.()??String(Date.now())+"-"+String(Math.random());
type OpenImplicit=(document:SurfaceDocument)=>void;

function ConstructionControls({mode,entry,p,index,onOpenCurve,onOpenSurface}:{mode:AtlasMode;entry:AtlasEntry;
  p:Readonly<Record<string,number>>;index:number;onOpenCurve?:(preset:Graph2DPreset)=>void;onOpenSurface?:(document:SurfaceDocument)=>void}){
  const [kind,setKind]=useState("translate"),[args,setArgs]=useState(["1","0","0","1"]),[error,setError]=useState("");
  const curve=mode==="curve",options=curve?["translate","rotate","scale","invert","pedal","orthotomic","offset","evolute"]:["translate","scale","invert","pedal","offset"];
  const keys=kind==="translate"?(curve?["dx","dy"]:["dx","dy","dz"]):kind==="invert"?(curve?["center x","center y","radius"]:["center x","center y","center z","radius"]):
    kind==="pedal"||kind==="orthotomic"?(curve?["center x","center y"]:["center x","center y","center z"]):kind==="rotate"?["angle (rad)"]:kind==="scale"?["factor"]:kind==="offset"?["distance"]:[];
  const choose=(k:string)=>{setKind(k);setArgs(k==="translate"?["1","0","0","1"]:k==="invert"?(curve?["0","0","1","1"]:["0","0","0","1"]):k==="pedal"||k==="orthotomic"?["0","0","0","1"]:["1","0","0","1"]);setError("");};
  const run=()=>{
    setError("");
    try{
      const a=keys.map((_,i)=>{if(!args[i]?.trim()||!Number.isFinite(Number(args[i])))throw new TypeError("Enter finite construction arguments.");return Number(args[i]);});
      const vec2:[number,number]=[a[0]!,a[1]!],vec3:[number,number,number]=[a[0]!,a[1]!,a[2]!];
      if(curve){
        const op:CurveConstruction=kind==="translate"?{kind,vector:vec2}:kind==="rotate"?{kind,angle:a[0]!}:kind==="scale"?{kind,factor:a[0]!}:
          kind==="invert"?{kind,center:vec2,radius:a[2]!}:kind==="pedal"||kind==="orthotomic"?{kind,center:vec2}:kind==="offset"?{kind,distance:a[0]!}:{kind:"evolute"};
        onOpenCurve?.(createConstructedCurveAtlasPreset(entry.id,p,index,op));
      }else{
        const op:SurfaceConstruction=kind==="translate"?{kind,vector:vec3}:kind==="scale"?{kind,factor:a[0]!}:kind==="invert"?{kind,center:vec3,radius:a[3]!}:
          kind==="pedal"?{kind,center:vec3}:{kind:"offset",distance:a[0]!};
        onOpenSurface?.(constructNativeSurface(createSurfaceAtlasCandidateDocument(entry.id,p,index),op,freshKey()));
      }
    }catch(error){setError((error as Error).message);}
  };
  return <details><summary>Native constructions</summary><fieldset><legend>Derived copy</legend>
    <label>Operator <select aria-label="Construction operator" value={kind} onChange={e=>choose(e.target.value)}>{options.map(k=><option key={k}>{k}</option>)}</select></label>
    {keys.map((key,i)=><label key={key}>{key}<input aria-label={"Construction "+key} type="number" step="any" value={args[i]} onChange={e=>{setArgs(args.map((a,j)=>j===i?e.target.value:a));setError("");}}/></label>)}
    <button type="button" disabled={curve?!onOpenCurve:!onOpenSurface} onClick={run}>Open constructed {curve?"Graph":"Surface"} copy</button>
    </fieldset><small>Pointwise native preflight only. Poles, rank loss and global regularity are not certified.</small>{error&&<p role="alert">{error}</p>}</details>;
}

function ImplicitPreview({document,onOpenImplicit}:{document:SurfaceDocument;onOpenImplicit?:OpenImplicit}){
  const required=atlasRequiresAdaptivePreview(document),supported=canExtractAdaptiveAtlasMesh(document);
  const [adaptive,setAdaptive]=useState(required),[cells,setCells]=useState(28),[depth,setDepth]=useState(5),[angle,setAngle]=useState(35),
    [mesh,setMesh]=useState<ReturnType<typeof extractAtlasImplicitMesh>|ReturnType<typeof extractAdaptiveAtlasImplicitMesh>>(),[error,setError]=useState(""),
    [view,setView]=useState<"projection"|"3d">("projection"),[probe,setProbe]=useState<{label:string;result:AtlasImplicitProbe}>(),[selectedMarker,setSelectedMarker]=useState("");
  const [fieldMode,setFieldMode]=useState<"mean"|"gaussian"|"directions">(),[field,setField]=useState<AtlasCurvatureSample[]>(),
    [pathStart,setPathStart]=useState<AtlasPoint3>(),[path,setPath]=useState<ReturnType<typeof atlasMeshEdgePath>>(),
    [resolutionStudy,setResolutionStudy]=useState<ReturnType<typeof studyAtlasImplicitResolution>>();
  const [polynomial,setPolynomial]=useState<ReturnType<typeof certifyAtlasPolynomialSingularities>>();
  const [continuous,setContinuous]=useState<ReturnType<typeof solveAtlasImplicitGeodesic>>(),[geoLength,setGeoLength]=useState("1");
  const [mixed,setMixed]=useState<ReturnType<typeof extractAtlasMixedHeightMesh>>();
  const mixedOK=useMemo(()=>qualifiesAtlasMixedHeight(document),[document]);
  const topology=useMemo(()=>mesh?analyzeAtlasMeshTopology(mesh.positions,mesh.indices):undefined,[mesh]);
  const certificate=useMemo(()=>certifyAtlasQuadraticSingularity(document),[document]);
  const inspect=(point:AtlasPoint3,label:string)=>setProbe({label,result:probeAtlasImplicitSurface(document,point)});
  const settings:AtlasPreviewSettings=adaptive?{method:"adaptive",depth}:{method:"uniform",cells};
  const seed=atlasImplicitEditorSeed(document),stats=mesh&&"adaptive" in mesh?mesh.adaptive:undefined;
  const reset=()=>{setMesh(undefined);setError("");setProbe(undefined);setSelectedMarker("");setField(undefined);setFieldMode(undefined);setPathStart(undefined);setPath(undefined);setResolutionStudy(undefined);setPolynomial(undefined);setContinuous(undefined);setMixed(undefined);};
  const generate=()=>{reset();try{setMesh(adaptive?extractAdaptiveAtlasImplicitMesh(document,depth):extractAtlasImplicitMesh(document,cells));}catch(e){setError((e as Error).message);}};
  const restore=async(file:File|undefined)=>{
    if(!file)return;reset();
    try{
      if(file.size>ATLAS_PREVIEW_RECEIPT_MAX_BYTES)throw Error("Receipt exceeds 1 MB.");
      const restored=restoreAtlasImplicitPreview(document,await file.text());
      setAdaptive(restored.settings.method==="adaptive");
      if(restored.settings.method==="adaptive")setDepth(restored.settings.depth);else setCells(restored.settings.cells);
      setMesh(restored.mesh);
    }catch(e){setError((e as Error).message);}
  };
  const save=(format:"json"|"obj")=>{
    if(!mesh)return;
    try{if(format==="json")download("math3d-implicit-preview.json",JSON.stringify(atlasImplicitPreviewEvidence(document,mesh,settings),null,2),"application/json");
      else download("math3d-implicit-preview.obj",exportAtlasImplicitObj(mesh),"text/plain");
    }catch(e){setError((e as Error).message);}
  };
  const studyState=():AtlasStudyState=>({settings,view,fieldMode,probe:probe?.result.point,pathStart,meshPath:!!path,geodesic:continuous?.request,resolutionStudy:!!resolutionStudy,polynomial:!!polynomial,mixed:!!mixed,angle});
  const restoreProject=async(file:File|undefined)=>{
    if(!file)return;
    try{
      if(file.size>2_000_000)throw Error("Atlas study Project exceeds 2 MB.");
      const r=restoreAtlasStudyProject(document,await file.text()),state=r.state;
      reset();setAdaptive(state.settings.method==="adaptive");if(state.settings.method==="adaptive")setDepth(state.settings.depth);else setCells(state.settings.cells);
      setMesh(r.mesh);setView(state.view);if(state.angle!==undefined)setAngle(state.angle);setFieldMode(state.fieldMode);
      if(state.fieldMode)setField(sampleAtlasCurvatureField(document,r.mesh));
      if(state.probe)inspect(state.probe,"Restored probe");
      setPathStart(state.pathStart);
      if(state.meshPath&&state.pathStart&&state.probe)setPath(atlasMeshEdgePath(r.mesh.positions,r.mesh.indices,state.pathStart,state.probe));
      if(state.geodesic){setGeoLength(String(state.geodesic.length));setContinuous(solveAtlasImplicitGeodesic(document,state.geodesic));}
      if(state.resolutionStudy)setResolutionStudy(studyAtlasImplicitResolution(document,[4,5]));
      if(state.polynomial)setPolynomial(certifyAtlasPolynomialSingularities(document));
      if(state.mixed&&mixedOK)setMixed(extractAtlasMixedHeightMesh(document));
    }catch(e){setError((e as Error).message);}
  };
  const project=(x:number,y:number,z:number)=>{
    if(!mesh)return [0,0] as const;
    const [x0,x1,y0,y1,z0,z1]=mesh.bounds,scale=105/Math.max(x1-x0,y1-y0,z1-z0),a=angle*Math.PI/180;
    x-=(x0+x1)/2;y-=(y0+y1)/2;z-=(z0+z1)/2;
    const X=x*Math.cos(a)-y*Math.sin(a),Y=(x*Math.sin(a)+y*Math.cos(a))*.5-z*.866;
    return [120+X*scale*1.6,108+Y*scale*1.6] as const;
  };
  const projectedPath=()=>{
    if(!mesh)return "";
    const point=(id:number)=>project(mesh.positions[3*id]!,mesh.positions[3*id+1]!,mesh.positions[3*id+2]!).map(v=>v.toFixed(2)).join(",");
    const stride=Math.max(1,Math.ceil(mesh.indices.length/3/3500))*3;
    let d="";for(let i=0;i<mesh.indices.length;i+=stride)d+="M"+point(mesh.indices[i]!)+"L"+point(mesh.indices[i+1]!)+"L"+point(mesh.indices[i+2]!)+"Z";
    return d;
  };
  return <section className="atlas-implicit-preview"><h4>Bounded native implicit contour</h4>
    <p>{adaptive?"Adaptive interval-pruned octree; possible critical and domain-risk cells are masked. No topology certification.":"Marching cubes on the reference box. No seam welding or global topology certification."}</p>
    {supported&&<label>Contour method <select value={adaptive?"adaptive":"uniform"} onChange={e=>{setAdaptive(e.target.value==="adaptive");reset();}}>
      {!required&&<option value="uniform">Uniform</option>}<option value="adaptive">Adaptive singularity-aware</option></select></label>}
    {adaptive?<label>Finest grid cells per axis <select value={depth} onChange={e=>{setDepth(Number(e.target.value));reset();}}>{[4,5,6].map(n=><option key={n} value={n}>{2**n}</option>)}</select></label>:
      <label>Grid cells per axis <select value={cells} onChange={e=>{setCells(Number(e.target.value));reset();}}>{Array.from(new Set([16,28,40,cells])).sort((a,b)=>a-b).map(n=><option key={n}>{n}</option>)}</select></label>}
    <button type="button" onClick={generate}>Generate implicit preview</button>
    <label>Restore Atlas study Project <input aria-label="Restore Atlas study Project" type="file" accept=".math3d,application/json" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void restoreProject(f);}}/></label>
    <label>Restore preview receipt <input aria-label="Restore preview receipt" type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void restore(f);}}/></label>
    {mesh&&<><label>Preview view <select value={view} onChange={e=>setView(e.target.value as "projection"|"3d")}><option value="projection">Projection</option><option value="3d">Interactive 3D</option></select></label>
      {view==="3d"?<AtlasImplicit3D positions={mesh.positions} indices={mesh.indices} bounds={mesh.bounds} masks={stats?.masks??emptyMasks} branchIds={stats?.branches.triangleBranchIds} onProbe={inspect} field={field} fieldMode={fieldMode} path={continuous?.trajectory.length?continuous.trajectory.map(p=>p.position):path?.path}/>:<><svg role="img" aria-label="Projected native implicit surface mesh" viewBox="0 0 240 216" width="100%"><path d={projectedPath()} fill="none" stroke="currentColor" strokeWidth=".35" opacity=".8"/>
      {stats?.masks.map((m,i)=>{const [cx,cy]=project(...m.center);return <circle key={i} cx={cx} cy={cy} r="1.7" fill={m.reason==="possible-critical"?"#d97706":m.reason==="domain-risk"?"#dc2626":"#d946ef"}><title>{m.reason}</title></circle>;})}</svg>
      <label>Rotate projection <input type="range" min="0" max="360" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label></>}
      <p>{mesh.indices.length/3} triangles · {mesh.sampleCount} field samples · max |F| {mesh.maxResidual===null?"n/a":mesh.maxResidual.toExponential(2)} (unscaled field residual)</p>
      {stats&&<><p aria-label="Adaptive contour diagnostics">{stats.pruned} pruned octree cells · {stats.activeCells} contoured cells · {stats.maskedCritical} possible critical cells (amber) · {stats.maskedDomain} domain-risk cells (red) · {stats.maskedAmbiguous} ambiguous-face cells (purple) · {stats.unresolved} unbracketed candidates.</p>
        <p aria-label="Branch and local error diagnostics">{stats.branches.branchCount??"Not analyzed"} connected triangle patches · {stats.branches.status==="sampled"?stats.branches.boundaryEdges:"n/a"} boundary edges · {stats.branches.status==="sampled"?stats.branches.nonmanifoldEdges:"n/a"} nonmanifold edges · {stats.refinementSamples} root refinement samples · max bracket width {stats.maxEdgeBracket.toExponential(2)} · sampled centroid distance proxy {stats.maxLocalDistanceProxy===null?"n/a":stats.maxLocalDistanceProxy.toExponential(2)} ({stats.localSamples} samples, {stats.localRejected} rejected).</p>
        <small>Critical candidates are not confirmed singularities. Markers capped at {stats.markerLimit}. Unbracketed and ambiguous cells may hide components; connected patches and sampled errors are not certified topology or Hausdorff bounds.</small>
        {!!stats.masks.length&&<label>Inspect candidate cell <select value={selectedMarker} onChange={e=>{setSelectedMarker(e.target.value);const m=stats.masks[Number(e.target.value)-1];if(e.target.value&&m)inspect(m.center,m.reason+" cell center");}}>
          <option value="">Select candidate</option>{stats.masks.map((m,i)=><option key={i} value={String(i+1)}>{i+1}: {m.reason} ({m.center.map(x=>x.toFixed(3)).join(", ")})</option>)}</select></label>}
      </>}
      <section aria-label="Topology and singularity qualification">
        <h5>Exact quadratic stationary-zero certificate</h5><p>{certificate.status}: {certificate.diagnostic}{certificate.point&&" Point = ("+certificate.point.join(", ")+")."}</p>
        <button type="button" onClick={()=>setPolynomial(certifyAtlasPolynomialSingularities(document))}>Certify polynomial stationary zeros</button>
        {polynomial&&<div aria-label="Polynomial certificate"><p>{polynomial.status}: {polynomial.diagnostic}</p><p>{polynomial.points.length} isolated rational witnesses · {polynomial.excludedBoxes} excluded boxes · {polynomial.unresolvedBoxes} unresolved boxes</p>
          {polynomial.points.map(p=><p key={p.coordinates.join(",")}>Point ({p.coordinates.join(", ")})</p>)}</div>}
        <h5>Preview mesh topology</h5>
        {topology?.status==="analyzed"?<><p>{topology.components.length} components · {topology.nonmanifoldVertices} nonmanifold vertices · {topology.nonmanifoldEdges} nonmanifold edges · {topology.duplicateFaces} duplicate faces · {topology.degenerateFaces} degenerate faces</p>
          <table><thead><tr><th>Component</th><th>V</th><th>E</th><th>F</th><th>χ</th><th>Boundary loops</th><th>Orientability</th><th>Genus</th></tr></thead><tbody>{topology.components.slice(0,40).map(t=><tr key={t.id}><td>{t.id}</td><td>{t.vertices}</td><td>{t.edges}</td><td>{t.faces}</td><td>{t.euler}</td><td>{t.boundaryLoops??"—"}</td><td>{t.orientable===null?"unqualified":t.orientable?"orientable":"nonorientable"}</td><td>{t.genus??(t.crosscaps!==null?t.crosscaps+" crosscaps":"—")}</td></tr>)}</tbody></table>
          <small>Exact Float32 triangle connectivity; genus refers to the mesh only, not the mathematical surface.</small></>:<p>Topology not analyzed: {topology?.status??"unavailable"}</p>}
      </section>
      {!!mesh.indices.length&&<section aria-label="3D differential study"><h5>Curvature samples and approximate geodesic</h5>
        <label>Curvature overlay <select value={fieldMode??""} onChange={e=>{const m=e.target.value as typeof fieldMode;setFieldMode(m||undefined);if(m){setField(sampleAtlasCurvatureField(document,mesh));setView("3d");}else setField(undefined);}}>
          <option value="">Off</option><option value="mean">Mean curvature</option><option value="gaussian">Gaussian curvature</option><option value="directions">Principal directions</option></select></label>
        {field&&<small>{field.length} native curvature sample points. Directions omitted at umbilics. Colors use symmetric sampled range (blue negative, red positive).</small>}
        <button type="button" disabled={!probe||probe.label.includes("cell center")} onClick={()=>{if(probe){setPathStart(probe.result.point);setPath(undefined);}}}>Set geodesic start from probe</button>
        <button type="button" disabled={!pathStart||!probe||probe.label.includes("cell center")} onClick={()=>{if(pathStart&&probe){const result=atlasMeshEdgePath(mesh.positions,mesh.indices,pathStart,probe.result.point);setPath(result);setContinuous(undefined);setView("3d");}}}>Compute mesh geodesic approximation to probe</button>
        {pathStart&&<p>Start: {pathStart.map(x=>x.toPrecision(4)).join(", ")}</p>}
        <label>Continuous arc length <input type="number" min=".01" step=".1" value={geoLength} onChange={e=>setGeoLength(e.target.value)}/></label>
        <button type="button" disabled={!probe?.result.normal||probe.label.includes("cell center")} onClick={()=>{if(probe?.result.normal){const n=probe.result.normal,dir=probe.result.principalDirections?.[0]??(Math.abs(n[0])<.8?[1,0,0]:[0,1,0]);setPath(undefined);setContinuous(solveAtlasImplicitGeodesic(document,{point:probe.result.point,direction:dir,length:Number(geoLength)}));setView("3d");}}}>Integrate continuous geodesic</button>
        {continuous&&<p aria-label="Continuous geodesic result">{continuous.status}: {continuous.reason} · {continuous.trajectory.length} accepted samples · max level proxy {continuous.maxDistanceProxy?.toExponential(3)??"n/a"} · max speed drift {continuous.maxSpeedDrift?.toExponential(3)??"n/a"}. Local initial-value trajectory; not a global shortest-path claim.</p>}
        {path===null?<p>No connected mesh-edge path.</p>:path&&<p>Mesh-edge path length = {path.length.toPrecision(6)} · {path.path.length} vertices · endpoint snapping {path.startSnap.toExponential(2)}, {path.endSnap.toExponential(2)}. Not a continuous geodesic.</p>}
      </section>}
      {mixedOK&&<section aria-label="Mixed resolution height mesh"><button type="button" onClick={()=>{try{setMixed(extractAtlasMixedHeightMesh(document));}catch(e){setError((e as Error).message);}}}>Create stitched mixed-resolution height mesh</button>
        {mixed&&<><p>{mixed.leafCount} leaves · {mixed.stitchedEdgeVertices} coarse-edge subdivisions · levels {Object.keys(mixed.levels).join(", ")} · sampled local height error {mixed.maxLocalHeightError.toExponential(3)}</p><AtlasImplicit3D positions={mixed.positions} indices={mixed.indices} bounds={mixed.bounds} masks={emptyMasks} onProbe={inspect}/></>}</section>}
      {supported&&<><button type="button" onClick={()=>{try{setResolutionStudy(studyAtlasImplicitResolution(document,[4,5]));}catch(e){setError((e as Error).message);}}}>Compare adaptive resolutions</button>
        {resolutionStudy&&<table aria-label="Adaptive resolution study"><thead><tr><th>Cells/axis</th><th>Triangles</th><th>Masked</th><th>Unbracketed</th><th>Sampled error</th></tr></thead><tbody>{resolutionStudy.map(r=><tr key={r.depth}><td>{r.cells}</td><td>{r.triangles}</td><td>{r.masked}</td><td>{r.unresolved}</td><td>{r.maxLocalDistanceProxy?.toExponential(3)??"n/a"}</td></tr>)}</tbody></table>}</>}
      {!!mesh.indices.length&&<button type="button" onClick={()=>{const i=mesh.indices[0]!;inspect([mesh.positions[3*i]!,mesh.positions[3*i+1]!,mesh.positions[3*i+2]!],"Mesh vertex");}}>Inspect mesh sample</button>}
      {probe&&<div aria-label="Implicit differential probe"><h5>{probe.label}</h5><p>{probe.result.status} at ({probe.result.point.map(x=>x.toPrecision(5)).join(", ")}) · F = {probe.result.value?.toExponential(3)??"n/a"} · |gradient| = {probe.result.gradientNorm?.toExponential(3)??"n/a"}</p>
        {probe.result.normal&&<p>Normal ({probe.result.normal.map(x=>x.toPrecision(4)).join(", ")}) · k₁ = {probe.result.principalCurvatures?.[0].toPrecision(5)} · k₂ = {probe.result.principalCurvatures?.[1].toPrecision(5)} · H = {probe.result.mean?.toPrecision(5)} · K = {probe.result.gaussian?.toPrecision(5)}</p>}
        <small>{probe.result.diagnostic}</small></div>}
      <div className="atlas-catalogue-tabs"><button type="button" onClick={()=>save("json")}>Export preview receipt (JSON)</button><button type="button" onClick={()=>save("obj")}>Export mesh (OBJ)</button><button type="button" onClick={()=>download("math3d-surface-study.json",JSON.stringify(atlasSurfaceStudyReport(document,mesh,{settings,probe:probe?.result,fieldMode,path,resolutionStudy,polynomial,continuous,mixed:mixed?{levels:mixed.levels,leafCount:mixed.leafCount,stitchedEdgeVertices:mixed.stitchedEdgeVertices,maxLocalHeightError:mixed.maxLocalHeightError}:undefined}),null,2),"application/json")}>Export scientific study (JSON)</button><button type="button" onClick={()=>{try{download("math3d-atlas-study.math3d",exportAtlasStudyProject(document,studyState()),"application/json");}catch(e){setError((e as Error).message);}}}>Export Atlas study Project</button></div>
    </>}
    {error&&<p role="alert">{error}</p>}
    {seed&&onOpenImplicit?<button type="button" onClick={()=>onOpenImplicit(document)}>Open native implicit editor copy</button>:<small>{required?"Adaptive preview only; the uniform native editor is not qualified for this reference.":"Reference box retained in preview; editor handoff requires a centered cube."}</small>}
  </section>;
}

function PeriodicMinimalStudy({id,scale}:{id:string;scale:number}){
  const [costa,setCosta]=useState<ReturnType<typeof createAtlasCostaPeriodMesh>>(),[error,setError]=useState("");
  const period=id==="riemann-skew-catenoid"?atlasRiemannPeriod(scale):null;
  const topology=costa?analyzeAtlasMeshTopology(costa.positions,costa.indices):null;
  const bound=costa?Math.max(...Array.from(costa.positions,Math.abs),1):1;
  return <section aria-label="Minimal surface period study"><h4>Period and end identification</h4>
    {period?<p>Parameter shift {period.parameterPeriod.toPrecision(7)}, angle shift π, translation ({period.translation.map(x=>x.toPrecision(6)).join(", ")}). Regular bands only; asymptotic plane transitions not meshed.</p>:
    <><button type="button" onClick={()=>{try{setCosta(createAtlasCostaPeriodMesh(48,scale));setError("");}catch(e){setError((e as Error).message);}}}>Generate periodic Costa mesh</button>
      {costa&&<><p>Square periods identified by shared indices; three truncated end neighborhoods. {topology?.components.map(c=>"χ="+c.euler+"; boundary loops="+c.boundaryLoops+"; genus="+c.genus).join(" · ")}</p>
      <AtlasImplicit3D positions={costa.positions} indices={costa.indices} bounds={[-bound,bound,-bound,bound,-bound,bound]} masks={emptyMasks} onProbe={()=>{}}/>
      <button type="button" onClick={()=>download("math3d-costa-period-study.json",JSON.stringify({scope:costa.scope,periods:costa.periods,punctures:costa.punctures,n:costa.n,scale:costa.scale,topology},null,2),"application/json")}>Export period study</button></>}</>}
    {error&&<p role="alert">{error}</p>}</section>;
}
function Entry({mode,entry,onOpenCurve,onOpenSurface,onOpenImplicit}:{mode:AtlasMode;entry:AtlasEntry;
  onOpenCurve?:(preset:Graph2DPreset)=>void;onOpenSurface?:(document:SurfaceDocument)=>void;onOpenImplicit?:OpenImplicit}){
  const defaults=()=>Object.fromEntries(Object.entries(atlasParameters(entry)).map(([k,v])=>[k,String(v)]));
  const [values,setValues]=useState(defaults),[index,setIndex]=useState(entry.canonicalRepresentation),[error,setError]=useState("");
  const rep=entry.representations[index]!;
  let p:Readonly<Record<string,number>>={};
  let reason="",parameterError=false;
  let implicit:SurfaceDocument|undefined;
  try{
    if(Object.values(values).some(v=>!v.trim()))throw new TypeError("Enter all parameter values.");
    p=atlasParameters(entry,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Number(v)])));
    const availability=checkAtlasRepresentation(mode,entry,rep,p);
    if(!availability.available)reason=availability.reason;
    if(mode==="surface"&&rep.kind==="implicit"&&checkAtlasImplicitSurface(entry,rep,p).available)
      implicit=createAtlasImplicitSurfaceDocument(entry.id,p,index);
  }catch(e){reason=(e as Error).message;parameterError=true;}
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
    {entry.requiresCapabilities.includes("native-special-functions")&&Object.values(rep.expressions).some(x=>/\b(?:jacobi|costa|besselj\(|besseli\(|ellipticf\(|ellipticeinc\()/.test(x))&&<small>Native real binary calls support portable numeric AST; fixed-parameter elliptic, Jacobi and Bessel argument AD is available. Exact symbolic and unsupported partial derivatives are withheld.</small>}
    {entry.topologyNotes&&<p>{entry.topologyNotes}</p>}
    {entry.existingNativeAtlasId&&<small>Existing qualified Atlas recipe: {entry.existingNativeAtlasId}. This entry opens an independent reference chart.</small>}
    {mode==="surface"&&rep.kind!=="implicit"&&<p><small>Native launch is an open rectangular chart; seam welding and singularity qualification are not asserted.</small></p>}
    <p><a href={entry.source.url} target="_blank" rel="noreferrer">MathCurve reference</a> · {entry.verification.scenarioCount} offline scenario(s)</p>
    <p>{entry.source.relationship}</p>
    {entry.source.formulaReferences?.length ? <ul>{entry.source.formulaReferences.map(url=><li key={url}><a href={url} target="_blank" rel="noreferrer">Formula reference — {new URL(url).hostname}</a></li>)}</ul> : null}
    {implicit?<p role="status">Bounded implicit contour available; parametric native launch remains disabled.</p>:reason?<p role="status">Reference only: {reason}</p>:<p role="status">Native formula and domain accepted; full scientific qualification is separate.</p>}
    {error&&<p role="alert">{error}</p>}
    {!parameterError&&implicit&&<ImplicitPreview key={implicit.identity.structuralHash} document={implicit} onOpenImplicit={onOpenImplicit}/>}
    {!reason&&["costa-minimal-patch","riemann-skew-catenoid"].includes(entry.id)&&<PeriodicMinimalStudy key={entry.id+":"+p.a} id={entry.id} scale={p.a??1}/>}
    {!reason&&rep.kind!=="implicit"&&<ConstructionControls key={index} mode={mode} entry={entry} p={p} index={index} onOpenCurve={onOpenCurve} onOpenSurface={onOpenSurface}/>}
    <button type="button" disabled={!!reason||(mode==="curve"?!onOpenCurve:!onOpenSurface)} onClick={launch}>Open fresh {mode==="curve"?"Graph":"Surface"} copy</button>
  </article>;
}
export function AtlasCataloguePanel({mode,query,onOpenCurve,onOpenSurface,onOpenImplicit}:{mode:AtlasMode;query?:string;
  onOpenCurve?:(preset:Graph2DPreset)=>void;onOpenSurface?:(document:SurfaceDocument)=>void;onOpenImplicit?:OpenImplicit}){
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
    {entry?<Entry key={entry.id} mode={mode} entry={entry} onOpenCurve={onOpenCurve} onOpenSurface={onOpenSurface} onOpenImplicit={onOpenImplicit}/>:<p>No matching entries.</p>}</>}
  </section>;
}
