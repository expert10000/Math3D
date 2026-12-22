import { PlaneInspector } from "./PlaneInspector";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { createMeshReportSnapshot, parseMeshReportSnapshot, type CanonicalJsonValue, type MeshSelfCrossingEvidence, type ProjectMeshReportSnapshot } from "@math3d/core";
import type { MeshAnalysisMeshIdentity, MeshAnalysisResult, MeshAnalysisResultStore } from "../mesh/analysisResultStore";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { attachMeshSelfCrossingEvidence, compareMeshReportBundles, matchesMeshSelfCrossingSource, type MeshReportBundle, type MeshReportComparison } from "../mesh/meshReportBundle";
import { createMeshReportFigures } from "../mesh/meshReportFigures";
import { DEFAULT_MESH_REFERENCE, type MeshNumericalVerification, type MeshReferenceSpec } from "../mesh/meshReportVerification";
import { DEFAULT_MESH_PUBLICATION, MESH_PUBLICATION_SECTIONS, meshHistogramSvg, meshReportBundleHtml, meshReportBundleCsv, type MeshReportPublicationOptions } from "../mesh/meshReportPublication";
import { meshReportLabel, meshReportValue } from "../mesh/meshScientificReport";
import { MeshRecordedResults } from "./MeshRecordedResults";
import "./meshReports.css";

type SavedEvidence = MeshReportBundle & { publication?: MeshReportPublicationOptions; comparison?: MeshReportComparison | null; benchmarks?: MeshNumericalVerification[] };
type ShowReportedCrossing = (source: MeshSelfCrossingEvidence["source"], pair: MeshSelfCrossingEvidence["examples"][number]) => string | null;
type Props = { mesh: MeshAnalysisMeshIdentity | null; meshData?: SurfaceMeshData | null; preview?: boolean; store: MeshAnalysisResultStore;
  documentSource?: MeshReportBundle["documentSource"];
  resourceChecksum?: string;
  selfCrossingEvidence?: MeshReportBundle["selfCrossingEvidence"];
  onShowReportedCrossing?: ShowReportedCrossing;
  onShowRecordedCrossing?: ShowReportedCrossing;
  resolveResult: (result: MeshAnalysisResult) => MeshAnalysisResult | null; onOpenAnalysis: () => void;
  snapshots?: readonly ProjectMeshReportSnapshot[]; projectTitle?: string;
  onSaveSnapshot?: (snapshot: ProjectMeshReportSnapshot) => void | Promise<void>;
  onDeleteSnapshot?: (id: string) => void | Promise<void>; onCaptureViewport?: () => Promise<string | null> };
const tabs = ["Overview", "Visual evidence", "Results", "Saved snapshots", "Compare", "Verification", "Publication"] as const;
type Tab = typeof tabs[number];
const download = (name: string, value: BlobPart, mime: string) => {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function MetricRows({ rows }: { rows: MeshReportBundle["geometry"] }) {
  return <table><thead><tr><th>Quantity</th><th>Value</th><th>Unit</th></tr></thead><tbody>{rows.map((r,i) =>
    <tr key={i}><th scope="row">{r.quantity}</th><td>{meshReportValue(r.value)}</td><td>{r.unit}</td></tr>)}</tbody></table>;
}
function QualityOverview({ bundle }: { bundle: MeshReportBundle }) {
  const quality = bundle.reports.filter(report => report.result.kind === "quality" && report.qualification.canUseCurrentValues);
  return <section className="mesh-report-card"><h3>Triangle quality</h3>
    {!quality.length ? <p>No current quality result recorded for this generation. Open Analysis to compute it.</p> : quality.map(report =>
      <div key={report.result.key}><div className="mesh-report-table-scroll"><table>
        <thead><tr><th>Quantity</th><th>Minimum</th><th>Mean</th><th>Maximum</th><th>Unit</th><th>Valid / excluded</th></tr></thead>
        <tbody>{report.distributions.map(field => <tr key={field.quantity}><th scope="row">{field.quantity}</th>
          <td>{meshReportValue(field.min)}</td><td>{meshReportValue(field.mean)}</td><td>{meshReportValue(field.max)}</td>
          <td>{field.unit}</td><td>{field.count} / {field.excluded}</td></tr>)}</tbody>
      </table></div><p>Recorded result version {report.result.version}. Quality metrics describe these triangles; suitability depends on the intended use.</p></div>)}
  </section>;
}
function VerificationView({ value }: { value: MeshNumericalVerification }) {
  return <article className="mesh-report-card" data-testid="mesh-numerical-verification" data-status={value.status}>
    <h3>{value.reference.kind} reference · {value.status}</h3><p>Source: {value.sourceKey}</p>
    <p>Reference center: {value.reference.center.map(meshReportValue).join(", ")} · {value.reference.kind==="sphere"?`radius ${meshReportValue(value.reference.radius)}`:value.reference.kind==="torus"?`major radius ${meshReportValue(value.reference.majorRadius)}, minor radius ${meshReportValue(value.reference.minorRadius)}`:"XY plane"}</p><p>Maximum reference-fit error: {meshReportValue(value.fitMaximumError)} mesh units · fit tolerance {meshReportValue(value.reference.fitTolerance)}</p><p>Absolute curvature tolerance: {meshReportValue(value.reference.absoluteTolerance)} · relative tolerance: {meshReportValue(value.reference.relativeTolerance)}. K errors use mesh units⁻²; H errors use mesh units⁻¹.</p>
    <div className="mesh-report-table-scroll"><table><caption>Accuracy and projected refinement</caption><thead><tr><th>Level / faces</th><th>Valid / excluded</th><th>K mean error</th><th>K max error</th><th>H mean error</th><th>H max error</th></tr></thead>
      <tbody>{value.levels.map((l,i)=><tr key={i}><th scope="row">{i} / {l.faces}</th><td>{l.valid} / {l.excluded}</td>
        <td>{meshReportValue(l.K?.meanAbsoluteError)}</td><td>{meshReportValue(l.K?.maxAbsoluteError)}</td><td>{meshReportValue(l.H?.meanAbsoluteError)}</td><td>{meshReportValue(l.H?.maxAbsoluteError)}</td></tr>)}</tbody></table></div>
    <p>Observed order K: {meshReportValue(value.observedOrderK)} · H: {meshReportValue(value.observedOrderH)}</p><p>{value.note}</p>
  </article>;
}
function SelfCrossingEvidenceView({ evidence, unavailable, showRecordedRevision, onShow }: {
  evidence: MeshSelfCrossingEvidence;
  unavailable: string | null;
  showRecordedRevision: boolean;
  onShow: (pair: MeshSelfCrossingEvidence["examples"][number]) => void;
}) {
  const { count, complete, resolvedPairs, totalPairs, component, source, examples } = evidence;
  return <section className="mesh-report-card" data-testid="mesh-report-self-crossings">
    <h3>Proper self-crossing evidence</h3>
    <p>Component starting at f{component.firstFace} · {component.faceCount.toLocaleString()} faces</p>
    <p>{count.toLocaleString()} proper {count === 1 ? "crossing" : "crossings"}{complete ? "" : " among resolved pairs"} ·{" "}
      {complete ? "Coverage complete" : "Coverage incomplete (check limit reached)"} ·{" "}
      {resolvedPairs.toLocaleString()} of {totalPairs.toLocaleString()} face pairs resolved</p>
    <p>Source revision {source.revision} · <code>{source.resourceChecksum}</code></p>
    {examples.length > 0 && <div className="mesh-report-table-scroll"><table>
      <thead><tr><th>Source faces</th><th>Crossing segment endpoints (mesh units)</th><th>Viewport</th></tr></thead>
      <tbody>{examples.map(pair => <tr key={`${pair.firstFace}:${pair.secondFace}`}>
        <th scope="row">f{pair.firstFace} × f{pair.secondFace}</th>
        <td>{pair.segment.map(({ x, y, z }) => `(${[x, y, z].map(meshReportValue).join(", ")})`).join(" to ")}</td>
        <td><button type="button" disabled={!!unavailable}
          aria-label={showRecordedRevision
            ? `Show recorded revision for f${pair.firstFace} × f${pair.secondFace}`
            : `Show f${pair.firstFace} × f${pair.secondFace} in Mesh`}
          aria-describedby={unavailable ? "mesh-reported-crossing-unavailable" : undefined}
          onClick={() => onShow(pair)}>{showRecordedRevision ? "Show recorded revision" : "Show in Mesh"}</button></td>
      </tr>)}</tbody>
    </table></div>}
    {unavailable && examples.length > 0 && <p id="mesh-reported-crossing-unavailable">{unavailable}</p>}
    {count > examples.length && <p>Showing {examples.length} of {count.toLocaleString()} detected pairs.</p>}
    <p>Coplanar overlap and touch-only contact are outside this check.</p>
  </section>;
}
export function MeshReportsPanel({ mesh, meshData, preview = false, documentSource, resourceChecksum, selfCrossingEvidence, onShowReportedCrossing, onShowRecordedCrossing,
  store, resolveResult, onOpenAnalysis, snapshots = [],
  projectTitle, onSaveSnapshot, onDeleteSnapshot, onCaptureViewport }: Props) {
  const [expanded,setExpanded]=useState(true), dialog=useRef<HTMLDialogElement>(null);
  const [tab,setTab]=useState<Tab>("Overview"), [bundle,setBundle]=useState<MeshReportBundle|null>(null);
  const [busy,setBusy]=useState(false), [saving,setSaving]=useState(false), [notice,setNotice]=useState("");
  const [snapshotId,setSnapshotId]=useState(""), [snapshotName,setSnapshotName]=useState("Mesh report snapshot");
  const [beforeId,setBeforeId]=useState(""), [afterId,setAfterId]=useState("live");
  const [reference,setReference]=useState<MeshReferenceSpec>({...DEFAULT_MESH_REFERENCE,center:[0,0,0]});
  const [verification,setVerification]=useState<MeshNumericalVerification|null>(null), [benchmarks,setBenchmarks]=useState<MeshNumericalVerification[]>([]);
  const [checking,setChecking]=useState(false), verificationWorker=useRef<Worker|null>(null);
  const [publication,setPublication]=useState<MeshReportPublicationOptions>({...DEFAULT_MESH_PUBLICATION,sections:[...MESH_PUBLICATION_SECTIONS]});
  const [histogramKey,setHistogramKey]=useState(""), [pdfBusy,setPdfBusy]=useState(false), [pdfUrl,setPdfUrl]=useState("");
  const activeKey=useRef(mesh?.key);activeKey.current=mesh?.key;
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{const el=dialog.current;if(!el)return;if(expanded&&!el.open)el.showModal();if(!expanded&&el.open)el.close();},[expanded]);
  useEffect(()=>()=>{verificationWorker.current?.terminate();},[]);
  useEffect(()=>{const open=()=>setExpanded(true);window.addEventListener("math3d:open-mesh-reports",open);return()=>window.removeEventListener("math3d:open-mesh-reports",open);},[]);
  useEffect(()=>()=>{if(pdfUrl)URL.revokeObjectURL(pdfUrl);},[pdfUrl]);
  useEffect(()=>{setVerification(null);verificationWorker.current?.terminate();setChecking(false);},[mesh?.key]);
  useEffect(()=>{
    if(!mesh||!meshData){setBundle(null);return;}
    let alive=true,worker:Worker|null=null;setBusy(true);
    const timer=setTimeout(()=>{
      const results=Object.fromEntries(Object.entries(store.entries).filter(([,r])=>r.identity.key===mesh.key).map(([key,r])=>[key,resolveResult(r)??{...r,payload:null}]));
      worker=new Worker(new URL("../workers/meshReportWorker.ts",import.meta.url),{type:"module"});
      worker.onmessage=event=>{
        if(!alive||activeKey.current!==mesh.key)return;setBusy(false);
        if(!event.data.ok){setNotice(event.data.error);return;}
        const next=event.data.value as MeshReportBundle;
        if(documentSource)next.documentSource=documentSource;
        try{const keys=new Set(next.reports.filter(r=>r.qualification.canUseCurrentValues).map(r=>r.result.key));
          next.figures=createMeshReportFigures(meshData,mesh.key,Object.entries(results).filter(([key])=>keys.has(key)).map(([,r])=>r));}
        catch(error){setNotice(`Report computed; illustration unavailable: ${String(error)}`);}
        setBundle(prior=>({...next,figures:[...next.figures,...(prior?.source.key===mesh.key?prior.figures.filter(f=>f.kind==="viewport"):[])]}));worker?.terminate();
      };
      worker.onerror=event=>{if(alive){setBusy(false);setNotice(event.message||"Report worker failed. Refresh to retry.");}};
      // Dependencies need their recorded versions, not unrelated meshes' large payloads.
      const metadataStore={...store,history:[],entries:Object.fromEntries(Object.entries(store.entries).map(([key,result])=>[key,{...result,payload:null}]))};
      worker.postMessage({type:"bundle",mesh:meshData,identity:mesh,store:metadataStore,results,preview});
    },250);
    return()=>{alive=false;clearTimeout(timer);worker?.terminate();};
  },[mesh,meshData,documentSource,store,resolveResult,refresh,preview]);
  const live=bundle && mesh && bundle.source.key===mesh.key
    ? attachMeshSelfCrossingEvidence({ ...bundle, verification: verification?.sourceKey===mesh.key ? verification : null },
      documentSource, resourceChecksum, preview ? undefined : selfCrossingEvidence)
    : null;
  const saved=useMemo(()=>snapshots.flatMap(snapshot=>{try{return[{snapshot,bundle:parseMeshReportSnapshot(snapshot).evidence as unknown as SavedEvidence}];}catch{return[];}}),[snapshots]);
  const selected=saved.find(item=>item.snapshot.id===snapshotId), visible=selected?.bundle??live;
  const visibleBenchmarks=selected?.bundle.benchmarks??benchmarks;
  const before=saved.find(item=>item.snapshot.id===beforeId)?.bundle;
  const after=afterId==="live"?live:saved.find(item=>item.snapshot.id===afterId)?.bundle;
  const comparison=useMemo(()=>before&&after?compareMeshReportBundles(before,after):null,[before,after]);
  const histograms=visible?.reports.flatMap(r=>r.distributions.filter(d=>d.histogram?.length).map(d=>({key:`${r.result.key}:${d.quantity}`,report:r,distribution:d})))??[];
  const histogram=histograms.find(h=>h.key===histogramKey)??histograms[0];
  const close=()=>setExpanded(false), openAnalysis=()=>{setExpanded(false);onOpenAnalysis();};
  const reportedCrossings = visible?.selfCrossingEvidence;
  const activeCrossingSource = !!reportedCrossings && matchesMeshSelfCrossingSource(reportedCrossings.source, documentSource, resourceChecksum);
  const showRecordedRevision = !preview && !activeCrossingSource && !!selected && !!onShowRecordedCrossing &&
    !!reportedCrossings && reportedCrossings.source.id === documentSource?.id;
  const crossingUnavailable = !onShowReportedCrossing || preview
    ? "Open the report's full indexed Mesh to show a crossing."
    : reportedCrossings && !activeCrossingSource && !showRecordedRevision
      ? "The active Mesh revision or checksum differs from the report. Open the recorded revision to show a crossing."
      : null;
  const showReportedCrossing = (pair: MeshSelfCrossingEvidence["examples"][number]) => {
    const show = showRecordedRevision ? onShowRecordedCrossing : onShowReportedCrossing;
    if (!reportedCrossings || crossingUnavailable || !show) return;
    const error = show(reportedCrossings.source, pair);
    if (error) setNotice(error);
    else close();
  };
  const runVerification=(type:"verify"|"benchmarks")=>{
    if(!mesh||!meshData)return;
    verificationWorker.current?.terminate();const worker=new Worker(new URL("../workers/meshReportWorker.ts",import.meta.url),{type:"module"});
    verificationWorker.current=worker;setChecking(true);setNotice("");
    worker.onmessage=event=>{if(activeKey.current!==mesh.key||verificationWorker.current!==worker)return;setChecking(false);
      if(event.data.ok){if(type==="verify")setVerification(event.data.value);else setBenchmarks(event.data.value);}else setNotice(event.data.error);
      worker.terminate();verificationWorker.current=null;};
    worker.onerror=event=>{setChecking(false);setNotice(event.message||"Verification worker failed.");worker.terminate();};
    worker.postMessage({type,mesh:meshData,identity:mesh,reference});
  };
  const evidence=():SavedEvidence=>{if(!visible)throw new Error("Compute or select a saved report first.");
    return{...visible,publication,comparison:selected?.bundle.comparison??comparison,benchmarks:selected?.bundle.benchmarks??benchmarks};};
  const saveSnapshot=async()=>{
    if(!live||!onSaveSnapshot)return;
    try{setSaving(true);const name=snapshotName.trim();if(!name)throw new Error("Name the snapshot first.");
      const snapshot=createMeshReportSnapshot({id:crypto.randomUUID(),name,createdAt:Date.now(),
        source:{meshId:live.source.meshId,revision:live.source.revision,key:live.source.key,label:live.source.label},
        evidence:JSON.parse(JSON.stringify({...live,publication,comparison,benchmarks})) as CanonicalJsonValue});
      await onSaveSnapshot(snapshot);setNotice("Snapshot saved inside the Project with its original mesh revision and figures.");setTab("Saved snapshots");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}finally{setSaving(false);}
  };
  const captureViewport=async()=>{
    const key=mesh?.key;if(!live||!key||!onCaptureViewport)return;
    try{const image=await onCaptureViewport();if(activeKey.current!==key)throw new Error("Mesh changed during capture; capture again.");
      if(!image||!/^data:image\/(png|jpeg);base64,/.test(image))throw new Error("Viewport capture is unavailable.");
      setBundle(prior=>prior?.source.key===key?{...prior,figures:[...prior.figures.filter(f=>f.kind!=="viewport"),{id:`${key}:viewport`,sourceKey:key,kind:"viewport",title:"Viewport capture",
        caption:"Captured from the active Mesh viewport with its current camera and visible overlays. Display evidence does not establish numerical correctness.",dataUrl:image,resultVersion:null}]}:prior);
    }catch(error){setNotice(String(error));}
  };
  const exportPublication=(format:"json"|"html"|"csv")=>{
    try{const data=evidence(),stem=`mesh-${data.source.label}`.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,100);
      download(`${stem}.report.${format}`,format==="json"?JSON.stringify(data,null,2):format==="html"?meshReportBundleHtml(data,publication,data.comparison):meshReportBundleCsv(data,data.comparison),
        format==="json"?"application/json":format==="html"?"text/html;charset=utf-8":"text/csv;charset=utf-8");
    }catch(error){setNotice(String(error));}
  };
  const renderPdf=async(save:boolean)=>{
    try{if(!window.meshReportPdf)throw new Error("Direct PDF export requires Math3D desktop. Export publication HTML for browser printing.");
      const data=evidence();setPdfBusy(true);const output=await window.meshReportPdf.render(meshReportBundleHtml(data,publication,data.comparison),save);
      setPdfUrl(URL.createObjectURL(new Blob([Uint8Array.from(output.bytes)],{type:"application/pdf"})));
      setNotice(output.saved?"PDF exported. Preview shows the same PDF bytes.":output.cancelled?"PDF save cancelled; preview remains available.":"PDF preview ready.");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}finally{setPdfBusy(false);}
  };
  const reportWorkspace = (<dialog ref={dialog} className="mesh-report-workspace" data-testid="mesh-report-workspace" onCancel={event=>{event.preventDefault();close();}} onClick={event=>event.stopPropagation()} aria-label="Mesh report workspace">
      <div className="mesh-reports mesh-report-dialog-layout"><header className="mesh-report-workspace-header"><div><span className="mesh-report-eyebrow">MATH3D / MESH SCIENTIFIC REPORTS</span><h2>{visible?.source.label??mesh?.label??"Mesh reports"}</h2><p>{projectTitle??"Save a snapshot to create a Project"} · {selected?"Immutable saved evidence":busy?"Updating report…":"Live mesh generation"}</p></div>
        <div className="mesh-report-actions"><button type="button" onClick={openAnalysis}>Open Analysis</button><button type="button" onClick={close}>Close reports</button></div></header>
      <div className="mesh-report-workspace-body"><nav className="mesh-report-navigation" aria-label="Report sections">
        {tabs.map(name=><button type="button" key={name} aria-current={tab===name?"page":undefined} onClick={()=>setTab(name)}>{name}</button>)}
        <label>Evidence source<select aria-label="Mesh report evidence source" value={selected?.snapshot.id??""} onChange={event=>{setSnapshotId(event.target.value);const item=saved.find(s=>s.snapshot.id===event.target.value);if(item?.bundle.publication)setPublication(item.bundle.publication);}}><option value="">Live mesh</option>{saved.map(s=><option key={s.snapshot.id} value={s.snapshot.id}>{s.snapshot.name}</option>)}</select></label>
        <button type="button" disabled={!meshData||busy} onClick={()=>{setSnapshotId("");setRefresh(n=>n+1);}}>Refresh live report</button><p>Freshness, topology checks and numerical accuracy are reported separately.</p>
      </nav><main className="mesh-report-content">
        {notice&&<p role="status" className="mesh-report-notice">{notice}</p>}
        {selected&&<p className="mesh-report-assessment" data-testid="mesh-report-snapshot-status"><strong>Frozen snapshot · {selected.snapshot.name}</strong>Retained measurements from {new Date(selected.snapshot.createdAt).toLocaleString()}. {selected.snapshot.source.key===mesh?.key?"The source fingerprint matches the active mesh; live analysis availability is checked separately.":"Historical source generation; these values do not describe the active mesh."}</p>}
        {tab==="Overview" && !selected && meshData?.indices && !preview &&
          <PlaneInspector key={mesh?.key} mesh={{positions:meshData.positions, indices:meshData.indices}} />}
        {tab==="Overview"&&<section data-testid="mesh-report-overview"><h2>Combined Mesh overview</h2>{!visible?<p>{busy?"Computing measurements on the represented triangles…":"Select a mesh or saved snapshot to inspect its evidence."}</p>:<>
          <p className="mesh-report-card">Source fingerprint: {visible.source.key}{visible.documentSource&&<span>Mesh document: {visible.documentSource.id} · revision {visible.documentSource.revision} · {visible.documentSource.structuralHash}</span>}</p><div className="mesh-report-summary-grid"><div className="mesh-report-card"><h3>Geometry</h3><MetricRows rows={visible.geometry}/></div><div className="mesh-report-card"><h3>Topology and winding</h3><MetricRows rows={visible.topology}/></div></div>
          {reportedCrossings && <SelfCrossingEvidenceView evidence={reportedCrossings} unavailable={crossingUnavailable} showRecordedRevision={showRecordedRevision} onShow={showReportedCrossing}/>}
          <QualityOverview bundle={visible}/><section className="mesh-report-card"><h3>Analysis completeness · {visible.coverage.filter(c=>c.status==="current").length}/{visible.coverage.length}</h3><table><thead><tr><th>Analysis</th><th>Recorded freshness</th><th>Check scope</th></tr></thead><tbody>{visible.coverage.map(r=><tr key={r.kind}><th scope="row">{meshReportLabel(r.kind)}</th><td>{r.status}</td><td>{r.reason}</td></tr>)}</tbody></table><p>Numerical reference verification: {visible.verification?.status??"not run"}. Topology and freshness checks alone do not verify accuracy.</p></section><ul>{visible.limitations.map((s,i)=><li key={i}>{s}</li>)}</ul></>}</section>}
        {tab==="Visual evidence"&&<section data-testid="mesh-report-visuals"><h2>Visual evidence</h2><button type="button" disabled={!live||!!selected||!onCaptureViewport} onClick={()=>void captureViewport()}>Capture viewport</button><div className="mesh-report-figures">{visible?.figures.map(f=><figure key={f.id}><img src={f.dataUrl} alt={f.title}/><figcaption><strong>{f.title}</strong><p>{f.caption}</p></figcaption></figure>)}</div>
          {histogram&&<section className="mesh-report-card"><label>Distribution<select aria-label="Mesh report histogram" value={histogram.key} onChange={event=>setHistogramKey(event.target.value)}>{histograms.map(h=><option key={h.key} value={h.key}>{h.report.title} · {h.distribution.quantity}</option>)}</select></label><div data-testid="mesh-report-histogram" dangerouslySetInnerHTML={{__html:meshHistogramSvg(histogram.distribution.histogram,histogram.distribution.quantity,histogram.distribution.unit)}}/><p>{histogram.distribution.count} valid samples · {histogram.distribution.excluded} excluded. Full-data counts; figures can use a sampled display.</p></section>}</section>}
        <section hidden={tab!=="Results"}>{selected?<><h2>Retained result summaries</h2>{visible?.reports.map((r,i)=><article className="mesh-report-card" key={i}><h3>{r.title}</h3><p>Recorded status: {r.qualification.status} · {r.result.backend} · v{r.result.version}</p><MetricRows rows={r.measurements}/><table><thead><tr><th>Field</th><th>Min</th><th>Mean</th><th>Max</th><th>Unit</th></tr></thead><tbody>{r.distributions.map(d=><tr key={d.quantity}><th scope="row">{d.quantity}</th><td>{meshReportValue(d.min)}</td><td>{meshReportValue(d.mean)}</td><td>{meshReportValue(d.max)}</td><td>{d.unit}</td></tr>)}</tbody></table></article>)}</>:<MeshRecordedResults mesh={mesh} store={store} resolveResult={resolveResult} onOpenAnalysis={openAnalysis}/>}</section>
        {tab==="Saved snapshots"&&<section data-testid="mesh-report-snapshots"><h2>Project report snapshots</h2><p>Snapshots retain values and figures for their exact source revision. They survive reopening the saved Project.</p><label>Snapshot name<input aria-label="Mesh snapshot name" maxLength={160} value={snapshotName} onChange={event=>setSnapshotName(event.target.value)}/></label><button type="button" disabled={!live||busy||checking||saving||!onSaveSnapshot} onClick={()=>void saveSnapshot()}>Save current report in Project</button>
          {!saved.length&&<p>No saved snapshots in this Project.</p>}{saved.map(item=><article className="mesh-report-card" key={item.snapshot.id}><h3>{item.snapshot.name}</h3><p>{item.snapshot.source.label} · {item.snapshot.source.revision}</p><div className="mesh-report-actions"><button type="button" onClick={()=>{setSnapshotId(item.snapshot.id);setTab("Overview");}}>Open snapshot</button><button type="button" onClick={()=>{setBeforeId(item.snapshot.id);setAfterId("live");setTab("Compare");}}>Compare with live mesh</button><button type="button" onClick={()=>download(`mesh-snapshot-${item.snapshot.id}.json`,JSON.stringify(item.snapshot,null,2),"application/json")}>Export snapshot JSON</button><button type="button" disabled={!onDeleteSnapshot} onClick={()=>void Promise.resolve().then(()=>onDeleteSnapshot?.(item.snapshot.id)).then(()=>{if(snapshotId===item.snapshot.id)setSnapshotId("");}).catch(e=>setNotice(String(e)))}>Remove saved snapshot</button></div></article>)}</section>}
        {tab==="Compare"&&<section data-testid="mesh-report-comparison"><h2>Before and after</h2><div className="mesh-report-actions"><label>Before<select aria-label="Mesh comparison before" value={beforeId} onChange={event=>setBeforeId(event.target.value)}><option value="">Select a saved snapshot</option>{saved.map(s=><option key={s.snapshot.id} value={s.snapshot.id}>{s.snapshot.name}</option>)}</select></label><label>After<select aria-label="Mesh comparison after" value={afterId} onChange={event=>setAfterId(event.target.value)}><option value="live">Live mesh</option>{saved.map(s=><option key={s.snapshot.id} value={s.snapshot.id}>{s.snapshot.name}</option>)}</select></label></div>
          {comparison?<><p>{comparison.sameLineage?"Same recorded mesh lineage. An operation is not inferred from metric changes.":"Different source identities: this compares measurements and does not establish operation lineage."} Quantities, recorded settings variants and units must match. Percent change is unavailable when the before value is zero.</p><div className="mesh-report-table-scroll"><table><thead><tr><th>Quantity / unit</th><th>Before</th><th>After</th><th>Delta</th><th>Change %</th></tr></thead><tbody>{comparison.rows.map(r=><tr key={r.quantity}><th scope="row">{r.quantity} / {r.unit}</th><td>{meshReportValue(r.before)}</td><td>{meshReportValue(r.after)}</td><td>{meshReportValue(r.delta)}</td><td>{meshReportValue(r.percent)}</td></tr>)}</tbody></table></div></>:<p>Save a report before an operation, then compare it with the edited mesh or another saved snapshot.</p>}</section>}
        {tab==="Verification"&&<section data-testid="mesh-report-verification"><h2>Numerical accuracy and convergence</h2>{!selected&&<><p>Choose an analytic reference explicitly. The source must fit it before curvature errors are reported. This does not change the mesh.</p><div className="mesh-report-reference-grid"><label>Reference<select aria-label="Mesh verification reference" value={reference.kind} onChange={event=>setReference(r=>({...r,kind:event.target.value as MeshReferenceSpec["kind"]}))}><option value="sphere">Sphere</option><option value="torus">Torus</option><option value="plane">XY plane</option></select></label>
          {(["radius","majorRadius","minorRadius","fitTolerance","absoluteTolerance","relativeTolerance","refinements"] as const).map(field=><label key={field}>{{radius:"Sphere radius",majorRadius:"Torus major radius",minorRadius:"Torus minor radius",fitTolerance:"Reference fit tolerance (mesh units)",absoluteTolerance:"Absolute curvature tolerance",relativeTolerance:"Relative curvature tolerance",refinements:"Projected refinement levels"}[field]}<input type="number" aria-label={`Mesh reference ${field}`} min={0} step="any" value={reference[field]} onChange={event=>setReference(r=>({...r,[field]:Number(event.target.value)}))}/></label>)}{reference.center.map((value,i)=><label key={i}>Center {"XYZ"[i]}<input type="number" aria-label={`Mesh reference center ${"XYZ"[i]}`} step="any" value={value} onChange={event=>setReference(r=>({...r,center:r.center.map((v,j)=>j===i?Number(event.target.value):v) as [number,number,number]}))}/></label>)}</div><div className="mesh-report-actions"><button type="button" disabled={!meshData||checking||!!selected} onClick={()=>runVerification("verify")}>Verify active mesh and refinement</button><button type="button" disabled={!meshData||checking||!!selected} onClick={()=>runVerification("benchmarks")}>Run sphere and torus benchmarks</button>{checking&&<button type="button" onClick={()=>{verificationWorker.current?.terminate();verificationWorker.current=null;setChecking(false);setNotice("Verification cancelled.");}}>Cancel verification</button>}</div>{checking&&<p role="status">Computing reference errors in a worker…</p>}</>}{visible?.verification&&<VerificationView value={visible.verification}/>} {!!visibleBenchmarks.length&&<><h3>Algorithm reference benchmarks</h3><p>These use separate generated reference meshes. They do not verify the active mesh.</p>{visibleBenchmarks.map(v=><VerificationView key={v.sourceKey} value={v}/>)}</>}</section>}
        {tab==="Publication"&&<section data-testid="mesh-report-publication"><h2>Publication and PDF</h2><div className="mesh-report-card"><label>Report title<input aria-label="Mesh report title" value={publication.title} maxLength={160} onChange={event=>setPublication(p=>({...p,title:event.target.value}))}/></label><label>Author<input aria-label="Mesh report author" value={publication.author} maxLength={160} onChange={event=>setPublication(p=>({...p,author:event.target.value}))}/></label><label>Notes<textarea aria-label="Mesh report notes" value={publication.notes} maxLength={4000} onChange={event=>setPublication(p=>({...p,notes:event.target.value}))}/></label><label><input type="checkbox" checked={publication.landscape} onChange={event=>setPublication(p=>({...p,landscape:event.target.checked}))}/>Landscape A4</label><fieldset><legend>Report sections</legend>{MESH_PUBLICATION_SECTIONS.map(section=><label key={section}><input type="checkbox" checked={publication.sections.includes(section)} onChange={event=>setPublication(p=>({...p,sections:event.target.checked?[...p.sections,section]:p.sections.filter(s=>s!==section)}))}/>{section}</label>)}</fieldset><div className="mesh-report-actions"><button type="button" disabled={!visible||pdfBusy} onClick={()=>void renderPdf(true)}>Export PDF</button><button type="button" disabled={!visible||pdfBusy} onClick={()=>void renderPdf(false)}>Preview PDF pages</button><button type="button" disabled={!visible} onClick={()=>exportPublication("html")}>Export publication HTML</button><button type="button" disabled={!visible} onClick={()=>exportPublication("json")}>Export combined JSON</button><button type="button" disabled={!visible} onClick={()=>exportPublication("csv")}>Export combined CSV</button></div><p>Desktop PDF export uses the same layout as the preview, with repeated table headers and numbered pages.</p></div>{pdfUrl&&<iframe className="mesh-report-pdf-preview" title="Mesh PDF page preview" src={pdfUrl}/>}</section>}
      </main></div></div>
    </dialog>);
  return <section className="mesh-reports" data-testid="mesh-reports">
    <div className="mesh-report-card"><strong>Mesh reports</strong><p>Overview, figures, saved evidence and publication.</p><button type="button" onClick={()=>setExpanded(true)}>Open report workspace</button><button type="button" onClick={openAnalysis}>Open Analysis</button></div>
    {typeof document === "undefined" ? reportWorkspace : createPortal(reportWorkspace, document.body)}
  </section>;
}
