import { useEffect, useMemo, useRef, useState } from "react";
import { SurfaceViewer, type CameraFitCommand, type CameraSyncState, type ViewportDebugSnapshot } from "../components/SurfaceViewer";
import { selectionChannel } from "../journeys/liveSelection";
import { ProfilePlot, readout } from "./ProfilePlot";
import { comparisonModel } from "./comparisonModel";
import { MAX_COMPARISON_VIEWPOINTS, writeComparisonView, type ComparisonView, type ComparisonViewpoint } from "./comparisonCheckpoint";
import { useComparisonDisplay } from "../mesh/useComparisonDisplay";
import { WorkspaceActionStrip, type ProfessionalWorkspaceAdapter } from "../workspace/WorkspaceActionStrip";
import type { useMeshFlow } from "./MeshFlow";
import "./liveComparison.css";

type Flow = ReturnType<typeof useMeshFlow>;
export function LiveComparison({ flow }: { flow: Flow }) {
  const { source, data, output, revisionKey } = flow;
  if (!source || !data || !output || !revisionKey || flow.stale) return null;
  return <Comparison key={revisionKey + "/" + flow.run?.id} flow={flow} source={source} data={data} output={output}
    revision={revisionKey + "/" + flow.run?.id} />;
}
function Comparison({ flow, source, data, output, revision }: {
  flow: Flow; source: NonNullable<Flow["source"]>; data: NonNullable<Flow["data"]>;
  output: NonNullable<Flow["output"]>; revision: string;
}) {
  const saved = flow.comparisonView?.revision === revision ? flow.comparisonView : undefined;
  const [layout, setLayout] = useState<ComparisonView["layout"]>(saved?.layout ?? "split");
  const [width, setWidth] = useState(saved?.width ?? 50);
  const [projection, setProjection] = useState<ComparisonViewpoint["projection"]>(saved?.projection ?? "perspective");
  const [viewpoints, setViewpoints] = useState(saved?.viewpoints ?? []);
  const [viewpointName, setViewpointName] = useState("");
  const [selectedViewpoint, setSelectedViewpoint] = useState("");
  const [overrideToken, setOverrideToken] = useState(1);
  const [faceFit, setFaceFit] = useState<CameraFitCommand[] | null>(null);
  const fitToken = useRef(0);
  const [linked, link] = useState(saved?.linked ?? true), [leader, lead] = useState(0);
  const [camera, sync] = useState<CameraSyncState | null>(saved?.poses[0] ?? null);
  const poses = useRef<ComparisonView["poses"]>([saved?.poses[0] ?? null,saved?.poses[1] ?? null]);
  // Initial values stay stable across selection updates and context switches.
  const initialPoses = useRef([...poses.current]);
  const linkedRef = useRef(linked);
  linkedRef.current = linked;
  const sharedPose = useRef<CameraSyncState|null>(saved?.poses[0] ?? null);
  const displayMotion = useRef<NonNullable<ReturnType<typeof useComparisonDisplay>[number]>["motion"] | undefined>(undefined);
  const receive = useMemo(() => [0,1].map(i => (next: CameraSyncState) => {
    poses.current[i] = next;
    if (linkedRef.current) {
      sharedPose.current=next;
      if(displayMotion.current)displayMotion.current.camera=next;
      else sync(next);
    }
  }), []);
  const [notice, message] = useState("");
  const [repairMode, setRepairMode] = useState(saved?.repair ?? false);
  const pair = repairMode && flow.repairMeshes ? flow.repairComparison : null;
  const model = useMemo(() => comparisonModel(data, output, revision), [data, output, revision]);
  const bus = useMemo(() => selectionChannel(revision, pick => (pick.kind === "face" || pick.kind === "sample") &&
    Number.isSafeInteger(pick.index) && pick.index >= 0 && pick.index < output.parents.length), [output, revision]);
  const choose = useRef(flow.choose);
  choose.current = flow.choose;
  useEffect(() => bus.subscribe(({pick}) => { if (pick.kind === "face" || pick.kind === "sample") choose.current(pick.index); }), [bus]);
  const row = model.row(flow.selected);
  const adapter: ProfessionalWorkspaceAdapter = {
    module: "mesh", actions: [],
    panes: { current: layout, select: next => {
      if (next === "single") lead(1);
      initialPoses.current = [...poses.current];
      setLayout(next);
    } },
    selection: {
      sourceGeneration: revision,
      accepts: pick => (pick.kind === "face" || pick.kind === "sample") &&
        Number.isSafeInteger(pick.index) && pick.index >= 0 && pick.index < output.parents.length,
      apply: (generation, pick) => bus.publish(generation, bus.revisionNumber(), pick),
    },
  };
  const select = (index: number, kind: "face" | "sample") =>
    adapter.selection!.apply(adapter.selection!.sourceGeneration, { kind, index });
  const meshes = useMemo(() => (pair && flow.repairMeshes ? [flow.repairMeshes.before,flow.repairMeshes.after] : [source.mesh, output.mesh]).map((mesh,i) => ({
    ...mesh, id: revision + "/" + i, color: i ? 0x16877c : 0x386092, flatShading: true, immutableBuffers:true,
  })), [source, output, revision, pair,flow.repairMeshes]);
  const displays=useComparisonDisplay(meshes);
  displayMotion.current=displays.every(Boolean)?displays[0]?.motion:undefined;
  if(displayMotion.current)displayMotion.current.camera=linked?sharedPose.current:null;
  const shownMeshes=useMemo(()=>meshes.map((mesh,i)=>({...mesh,comparisonDisplay:displays[i]})),[meshes,displays]);
  const faces = pair ? [pair.previous.face,pair.repaired.face] : [row.parent,row.child];
  const outlines = useMemo(() => meshes.map((mesh,i)=>{
    const face=i ? (pair?.repaired.face ?? row.child) : (pair?.previous.face ?? row.parent);
    const vertices=[0,1,2,0].map(k=>{
      const index=mesh.indices?.[3*face+k] ?? 3*face+k;
      return {x:mesh.positions[3*index],y:mesh.positions[3*index+1],z:mesh.positions[3*index+2]};
    });
    return [{lines:[vertices],color:0xff9c18,widthPixels:3,renderOrder:950}];
  }),[meshes,pair,row.child,row.parent]);
  const block = Math.floor(row.child / 128) * 128;
  const profile = useMemo(() => {
    const values = model.result.slice(block, block+128);
    return { axis: "Child face", unit: "1", x: values.map((_,i) => block+i), series: [
      { label: "Source shape", color: "#386092", values: values.map((_,i) => model.before[output.parents[block+i]]) },
      { label: "Refined shape", color: "#16877c", values },
    ] };
  }, [block, model, output]);
  const key = "math3d.journey.comparison." + revision;
  const currentPoses = (): ComparisonView["poses"] => {
    const pose = sharedPose.current;
    return linked && pose ? [pose, pose] : [...poses.current];
  };
  const saveView = (marks: readonly ComparisonViewpoint[] = viewpoints) =>
    flow.saveComparisonView(writeComparisonView({ revision, layout, width, linked, repair: !!pair,
      poses: currentPoses(), projection, viewpoints: marks }));
  const addViewpoint = () => {
    const name = viewpointName.trim();
    const captured = currentPoses();
    if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name) ||
      viewpoints.some(mark => mark.name === name) || viewpoints.length >= MAX_COMPARISON_VIEWPOINTS ||
      !captured.some(Boolean)) {
      message("Use a new name and an active camera. Up to 12 viewpoints can be saved.");
      return;
    }
    const marks = [...viewpoints, {name, face: row.child, layout, width, linked, repair: !!pair, poses: captured, projection }];
    setViewpoints(marks);
    setSelectedViewpoint(name);
    setViewpointName("");
    saveView(marks);
    message("Viewpoint captured. Save the Project to retain it.");
  };
  const restoreViewpoint = () => {
    const mark = viewpoints.find(item => item.name === selectedViewpoint);
    if (!mark || mark.repair && !flow.repairMeshes || !select(mark.face, "face")) {
      message("The saved viewpoint requires its original comparison and selected face.");
      return;
    }
    setLayout(mark.layout); setWidth(mark.width); link(mark.linked);
    lead(mark.layout === "single" ? 1 : 0);
    setRepairMode(mark.repair); setProjection(mark.projection); setFaceFit(null);
    poses.current = [...mark.poses];
    initialPoses.current = [...mark.poses];
    sharedPose.current = mark.poses[0] ?? mark.poses[1];
    sync(sharedPose.current);
    setOverrideToken(token => token + 1);
    message("Saved viewpoint restored.");
  };
  const fitFaces = () => {
    const groups = outlines.map(outline => outline[0]!.lines[0]!.slice(0, 3));
    const command = (points: typeof groups[number], token: number): CameraFitCommand => {
      const bounds = (["x", "y", "z"] as const).map(axis => {
        const values = points.map(point => point[axis]);
        return [Math.min(...values), Math.max(...values)] as const;
      });
      const [x, y, z] = bounds.map(([min, max]) => (min + max) / 2);
      return { token, center: { x, y, z },
        radius: Math.max(1e-5, Math.hypot(...bounds.map(([min, max]) => max - min)) / 2), padding: 1.24 };
    };
    const token = --fitToken.current;
    const shared = linked ? command(groups.flat(), token) : null;
    setFaceFit(groups.map(points => shared ?? command(points, token)));
  };
  const panes = useRef<(HTMLElement | null)[]>([]);
  const observeCamera = useMemo(() => [0,1].map(i => (view: ViewportDebugSnapshot) => {
    const pane = panes.current[i];
    if (pane) pane.dataset.cameraPosition = JSON.stringify(view.camera.position);
  }), []);
  return <section className="live-comparison" aria-label="Live Mesh comparison">
    <nav aria-label="Comparison controls">
      {flow.repairMeshes && <label><input type="checkbox" checked={repairMode} onChange={e=>setRepairMode(e.target.checked)}/> Compare approved repair stations</label>}
      {flow.repairMeshes && <button onClick={flow.exportRepairArchive}>Export historical mesh</button>}
      {flow.repairComparison && !flow.repairMeshes && <label>Import historical mesh
        <input type="file" accept=".math3d-repair" onChange={e=>{
          const file=e.target.files?.[0];e.target.value="";if(file)void flow.importRepairArchive(file);
        }}/></label>}
      <WorkspaceActionStrip adapter={adapter} />
      <label>Pane width <input type="range" min="25" max="75" value={width} onChange={e=>setWidth(+e.target.value)}/></label>
      <label><input type="checkbox" checked={linked} onChange={e=>link(e.target.checked)}/> Link cameras</label>
      <label>Projection <select value={projection} onChange={event => setProjection(event.target.value === "orthographic" ? "orthographic" : "perspective")}>
        <option value="perspective">Perspective</option><option value="orthographic">Orthographic</option>
      </select></label>
      <button onClick={fitFaces}>Fit selected faces</button>
      <button onClick={() => { setFaceFit(null); flow.reframe(); }}>Reset cameras</button>
      <button onClick={()=>{
        saveView();
        message("View captured. Save the Project to retain it.");
      }}>Capture Project view</button>
      <details>
        <summary>Viewpoints</summary>
        <label>Viewpoint name <input maxLength={48} value={viewpointName} onChange={event => setViewpointName(event.target.value)} /></label>
        <button type="button" onClick={addViewpoint}>Save viewpoint</button>
        {viewpoints.length > 0 && <>
          <label>Saved viewpoint <select value={selectedViewpoint} onChange={event => setSelectedViewpoint(event.target.value)}>
            <option value="">Choose viewpoint</option>
            {viewpoints.map(mark => <option key={mark.name}>{mark.name}</option>)}
          </select></label>
          <button type="button" disabled={!selectedViewpoint} onClick={restoreViewpoint}>Restore viewpoint</button>
        </>}
      </details>
      <button onClick={()=>{try {localStorage.setItem(key,JSON.stringify(model.checkpoint(row.child)));message("Checkpoint saved");} catch {message("Storage unavailable");}}}>Save selection</button>
      <button onClick={()=>{try {select(model.replay(JSON.parse(localStorage.getItem(key) ?? "null")), "face");message("Selection replayed");} catch {message("No matching checkpoint");}}}>Replay selection</button>
      <button onClick={()=>flow.compare(null)}>Return to Journey</button>
    </nav>
    <div className="live-comparison-grid" data-layout={layout} style={{gridTemplateColumns:layout==="single"?"1fr":width+"fr "+(100-width)+"fr"}}>
    {shownMeshes.map((mesh,i) => (layout!=="single" || i===1) && <article key={i} ref={el=>{panes.current[i]=el;}} onPointerDownCapture={()=>lead(i)} onFocusCapture={()=>lead(i)}>
      <h3>{pair ? (i ? "After repair" : "Before repair") : (i ? "After refinement" : "Before refinement")} · face {faces[i]}</h3>
      <div className="live-scene"><SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={mesh} wireframe
        meshInteractionQualityMode={mesh.comparisonDisplay?"full":undefined}
        colorMode="solid" inspectEnabled={!pair} overlayPolylineGroups={outlines[i]} showOverlayControls={false}
        cameraFitCommand={faceFit?.[i] ?? flow.fit} viewProjection={projection}
        preserveInitialFraming={!!initialPoses.current[i]} cameraOverride={initialPoses.current[i]} cameraOverrideToken={overrideToken}
        isCameraLeader={!linked || layout==="single" || leader===i} cameraSync={linked && !displayMotion.current ? camera : null}
        onCameraSync={receive[i]} onViewportDebug={observeCamera[i]} onInspectPick={p=>{if(p.faceIndex!==undefined) select(i ? p.faceIndex : model.firstChild.get(p.faceIndex) ?? -1,"face");}} /></div>
    </article>)}
    {layout==="quad" && pair && <>{[pair.previous,pair.repaired].map(r=><aside key={r.id}><h3>{r.id} · r{r.revision}</h3><p>Station {r.station} · {r.wall} wall · s = {readout(r.distance)} u</p><p>Minimum angle {readout(r.minimumAngle)}°</p><small>{r.previewFingerprint}</small></aside>)}</>}
    {layout==="quad" && !pair && <><ProfilePlot profile={profile} label="Corresponding triangle quality" index={row.child-block} onPick={i=>select(block+i,"sample")}/>
    <aside aria-label="Selection provenance"><h3>Numerical inspector</h3><label>Child face <input type="number" min={0} max={output.parents.length-1}
      value={row.child} onChange={e=>select(e.target.valueAsNumber,"face")}/></label>
      <p>{source.name} · revision {source.revision} → source triangle {row.parent} → child {row.child}</p>
      <p>Shape quality {readout(row.before)} → {readout(row.after)} · Δ {readout(row.delta)} (dimensionless)</p>
      <small>{source.fingerprint}</small></aside></>}
    </div><output>{notice || flow.repairArchiveStatus}</output>
  </section>;
}
