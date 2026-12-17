import {useEffect,useRef,useState} from "react";
import type {NativeGeometryStudy} from "../surfaceAnalysis/nativeGeometryStudy";
import {benchmarkNativeGeometryStudy,nativeGeometryQualificationJson,
  type NativeGeometryQualification,type NativeGeometryQualificationPhase} from "../surfaceAnalysis/nativeGeometryQualification";
import {startNativeGeometryQualification} from "../surfaceAnalysis/nativeGeometryQualificationJob";

const fmt=(x:number|null|undefined)=>x===null||x===undefined?"Unavailable":Number(x.toPrecision(6)).toString();
export function NativeGeometryQualificationPanel({study,onDownload,savedMeshMismatch=false}:{study:NativeGeometryStudy;
  onDownload:(text:string)=>void;savedMeshMismatch?:boolean}){
  const [result,setResult]=useState<NativeGeometryQualification|null>(null);
  const [benchmark,setBenchmark]=useState<ReturnType<typeof benchmarkNativeGeometryStudy>|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [phase,setPhase]=useState<NativeGeometryQualificationPhase|null>(null);
  const [runningHash,setRunningHash]=useState<string|null>(null);
  const running=runningHash===study.reportHash;
  const active=useRef<ReturnType<typeof startNativeGeometryQualification>|null>(null);
  useEffect(()=>()=>{const job=active.current;active.current=null;job?.cancel();},[study.reportHash]);
  const current=result?.report.studyHash===study.reportHash?result:null;
  const act=(fn:()=>void)=>{setError(null);try{fn();}catch(e){setError(e instanceof Error?e.message:"Qualification failed.");}};
  const run=()=>{
    if(active.current)return;
    setError(null);setResult(null);setBenchmark(null);setPhase(null);setRunningHash(study.reportHash);
    const job=startNativeGeometryQualification(study,undefined,undefined,next=>{if(active.current===job)setPhase(next);});active.current=job;
    void job.result.then(outcome=>{
      if(active.current!==job)return;
      active.current=null;setRunningHash(null);
      if(outcome.status==="report")setResult(outcome.qualification);
      else setError(outcome.error);
    });
  };
  const measure=()=>act(()=>{
    setBenchmark(null);const s=study.report.settings;
    setBenchmark(benchmarkNativeGeometryStudy(study.report.source,{levels:s.levels,maxWork:s.maxWork,maxEvaluations:s.maxEvaluations,
      ...(s.geodesic?{geodesic:s.geodesic}:{})},3,{deadlineMs:Date.now()+6000}));
  });
  return <section aria-label="Scientific qualification of native geometry" style={{display:"grid",gap:6}}>
    <strong>Scientific qualification (MK-D10)</strong>
    <small>Replays the source and exact study options, checks analytical curvature, topology and applicable smooth integrals. Qualification is scoped to these checks, not a certificate of a solid or a general mathematical proof.</small>
    {savedMeshMismatch&&<p role="status">Saved Mesh bytes did not reproduce. These checks concern the current regenerated chart only, not the saved Mesh.</p>}
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      <button type="button" disabled={running} onClick={run}>Run scientific qualification</button>
      <button type="button" disabled={running} onClick={measure}>Benchmark 3 study runs</button>
      {running&&<button type="button" onClick={()=>active.current?.cancel()}>Cancel qualification</button>}
    </div>
    {running&&<p role="status">Running scientific qualification…{phase?` (${phase})`:null}</p>}
    {error&&<p role="alert">{error}</p>}
    {current&&<>
      <p role="status">{current.report.status} · {current.report.checks.filter(c=>c.status==="pass").length} passed checks</p>
      <table aria-label="Scientific qualification checks" style={{width:"100%",fontSize:".8em"}}><thead><tr><th>Check</th><th>Status</th><th>Evidence</th></tr></thead>
        <tbody>{current.report.checks.map(c=><tr key={c.id}><td>{c.id}</td><td>{c.status}</td><td>{c.detail}</td></tr>)}</tbody></table>
      {!!current.report.analytical.length&&<table aria-label="Analytical curvature comparison" style={{width:"100%",fontSize:".8em"}}>
        <thead><tr><th>Grid</th><th>Coverage</th><th>Max scaled K error</th><th>Max scaled H error</th></tr></thead>
        <tbody>{current.report.analytical.map(a=><tr key={a.side}><td>{a.side}²</td><td>{a.compared}/{a.expected}</td><td>{fmt(a.maxScaledK)}</td><td>{fmt(a.maxScaledH)}</td></tr>)}</tbody></table>}
      {current.report.smoothIntegral&&current.report.smoothIntegral.status!=="completed"&&<small>Closed-surface integral: {current.report.smoothIntegral.status} · {current.report.smoothIntegral.reason}</small>}
      {current.report.smoothIntegral?.reference&&<><small>Closed recipe: {current.report.smoothIntegral.reference.surface} · expected area {fmt(current.report.smoothIntegral.reference.area)} · expected integral K dA {fmt(current.report.smoothIntegral.reference.gaussianIntegral)}</small>
        <table aria-label="Smooth closed-surface integral convergence" style={{width:"100%",fontSize:".8em"}}><thead><tr><th>Midpoint grid</th><th>Area</th><th>Integral K dA</th><th>GB residual</th></tr></thead>
          <tbody>{current.report.smoothIntegral.levels.map(l=><tr key={l.side}><td>{l.side}²</td><td>{fmt(l.area)}</td><td>{fmt(l.gaussianIntegral)}</td><td>{fmt(l.gaussBonnetResidual)}</td></tr>)}</tbody></table></>}
      <small>Qualification hash {current.reportHash}</small>
      <button type="button" onClick={()=>act(()=>onDownload(nativeGeometryQualificationJson(current)))}>Export qualification JSON</button>
    </>}
    {benchmark&&<small role="status">Local elapsed times: {benchmark.samples.map(s=>fmt(s.elapsedMs)+" ms").join(", ")||"no completed samples"} · median {fmt(benchmark.medianMs)} ms · {benchmark.reproduced?"all requested study hashes reproduced":"incomplete or non-reproducible runs"}. Timing is environment-specific and excluded from qualification hashes.</small>}
  </section>;
}
