import { useMemo, useState } from "react";
import { SurfaceViewer } from "../components/SurfaceViewer";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import WorkerFactory from "../workers/meshInspectionWorker.ts?worker&inline";
import { sectionPath, type MeshStudyPath, type MeshStudyRequest, type MeshStudyResult } from "./meshStudyModel";
import { readout } from "./ProfilePlot";
import { Measures, StudyDialog, StudyRange } from "./StudyDialog";
import type { StudyProfile } from "./studyProfile";
import { useStudyJob } from "./useStudyJob";

const steps = ["Quality & curvature", "Refine & repair", "Sections", "Solid check"];
const hints = [
  "Pick a triangle, a minimum-angle bin or a curvature peak. All measurements use the original indices.",
  "Compare a proposed edit with the source. Save a detached copy to Geometry to keep both.",
  "Move a coordinate plane through the mesh. Select a path and send its ordered vertices to Curves.",
  "Check the original triangles for orientation, shell nesting and intersections. Volume requires a valid result.",
];
type Operation = Extract<MeshStudyRequest, { stage: "edit" }>["operation"];

function outline(mesh: SurfaceMeshData, face: number) {
  const p = mesh.positions;
  return [0, 1, 2, 0].map(j => {
    const k = 3 * (mesh.indices?.[face * 3 + j] ?? face * 3 + j);
    return { x: p[k], y: p[k + 1], z: p[k + 2] };
  });
}

function AngleBars({ counts, select }: { counts: number[]; select: (i: number) => void }) {
  const max = Math.max(1, ...counts);
  return <div className="study-angle-bars" role="group" aria-label="Minimum angle distribution in degrees">
    {counts.map((count, i) => {
      const text = 5 * i + " to " + (5 * i + 5) + " degrees, " + count + " faces";
      return <button key={i} type="button" title={text} aria-label={text} disabled={!count} onClick={() => select(i)}>
        <span>{count}</span><i style={{ height: Math.ceil(60 * count / max) }} /><span>{5 * i}°</span>
      </button>;
    })}
  </div>;
}

export function MeshStudy({ mesh, close, section, save, plot, tools, initialStep = 0 }: {
  initialStep?: number;
  mesh: SurfaceMeshData | null; close: () => void;
  section: (path: MeshStudyPath) => void; save: (preview: SurfaceMeshData) => void;
  plot: (profile: StudyProfile) => void; tools: (tab: "analyze" | "operations") => void;
}) {
  const [step, setStep] = useState(initialStep), [selected, select] = useState<number | null>(null);
  const [operation, setOperation] = useState<Operation>("refine"), [ring, setRing] = useState(false);
  const [axis, setAxis] = useState<"z" | "y">("z"), [percent, setPercent] = useState(50);
  const [pathIndex, setPath] = useState(0), [budget, setBudget] = useState(100000);
  const [wire, setWire] = useState(true), [compare, showSource] = useState(false);
  const [error, setError] = useState("");
  const vertices = (mesh?.positions.length ?? 0) / 3, faces = (mesh?.indices?.length ?? vertices) / 3;
  const sourceFace = Math.min(Math.max(0, faces - 1), selected ?? 0);
  const editFace = step === 1 && operation !== "seams" ? sourceFace : 0;
  const blocked = !mesh || !faces ? "Open a preset, a file or a Geometry object in Mesh to begin." :
    faces > 50000 || vertices > 150000 ? "This interactive study supports up to 50,000 faces and 150,000 vertices. Use the full Mesh tools for larger data." : "";
  const request = useMemo<MeshStudyRequest | null>(() => {
    if (!mesh || blocked) return null;
    const source = { label: mesh.label, positions: mesh.positions, indices: mesh.indices };
    if (step === 1) return { source: { ...source, uvs: mesh.uvs }, stage: "edit", operation, ring, face: editFace };
    if (step === 2) return { source, stage: "slice", axis, fraction: percent / 100 };
    if (step === 3) return { source, stage: "solid", budget };
    return { source, stage: "quality" };
  }, [mesh, blocked, step, operation, ring, editFace, axis, percent, budget]);
  const job = useStudyJob<MeshStudyResult>(WorkerFactory, request);
  const result = job.result;
  const quality = result?.stage === "quality" ? result : null;
  const edit = result?.stage === "edit" ? result : null;
  const slice = result?.stage === "slice" ? result : null;
  const solid = result?.stage === "solid" ? result : null;
  const evidence = solid?.report;
  const face = selected == null && quality && quality.worst >= 0 ? quality.worst : sourceFace;
  const path = useMemo(() => slice && sectionPath(slice, pathIndex), [slice, pathIndex]);
  const preview = edit && !compare ? edit.output : null;
  const marked = useMemo(() => {
    if (!mesh || blocked) return null;
    const lines = step === 2 ? path ? [path.points] : [] :
      step === 3 && selected === null ? [] : [outline(mesh, face)];
    return [{ lines, color: 0xed5b25, opacity: 1, renderOrder: 950, widthPixels: 4 }];
  }, [step, mesh, blocked, face, path, selected]);
  const check = quality?.integratedK != null && quality.summary.euler != null ?
    Math.abs(quality.integratedK - 2 * Math.PI * quality.summary.euler) : null;
  function change(i: number) {
    if (quality) select(face);
    showSource(false); setError(""); setStep(i);
  }
  function act(fn: () => void) {
    try { fn(); } catch (e) { setError((e as Error).message); }
  }
  const { source: _source, ...settings } = request ?? { source: null };
  const report = result && {
    mesh: mesh?.label, fingerprint: result.fingerprint, vertices, faces, settings, face,
    units: { length: "scene-unit", angle: "deg", volume: "scene-unit³" },
    ...(quality && { summary: quality.summary, angles: quality.distribution, integratedK: quality.integratedK,
      gaussBonnetResidual: check, usableFaces: quality.count, maximumMeanFace: quality.peak,
      probe: { minimumAngleDeg: quality.angles[face], meanAbsoluteH: quality.H[face], meanK: quality.K[face] } }),
    ...(edit && { before: edit.before, after: edit.after, affected: edit.affected, risky: edit.risky, parents: edit.parents, uvStatus: edit.uvStatus }),
    ...(slice && { slice, pathIndex }), ...(solid && { evidence, reason: solid.reason }),
  };
  return <StudyDialog module="Mesh" title="Mesh inspection" steps={steps} index={step} change={change}
    close={close} report={report} hint={hints[step]} controls={<>
      {step <= 1 && !blocked && <StudyRange label="Source face" min={0} max={faces - 1} value={face} change={select} />}
      {step === 0 && quality && <div className="study-actions">
        <button disabled={quality.worst < 0} onClick={() => select(quality.worst)}>Smallest angle</button>
        <button disabled={quality.peak < 0} onClick={() => select(quality.peak)}>Peak |H|</button>
      </div>}
      {step === 1 && <>
        <label>Operation<select value={operation} onChange={e => { setOperation(e.target.value as Operation); setError(""); }}>
          <option value="refine">Conforming split</option>
          <option value="winding">Repair shell winding</option>
          <option value="seams">Join identical vertices</option>
        </select></label>
        {operation === "refine" && <label><input type="checkbox" checked={ring} onChange={e => setRing(e.target.checked)} />Include edge neighbors</label>}
        <label><input type="checkbox" checked={compare} onChange={e => showSource(e.target.checked)} />Show original</label>
        <p>{operation === "winding" ? "Orients the selected shell consistently. Check the outward direction separately. The copy omits UV coordinates." :
          "Joins exactly coincident positions. Separate shells can become connected. Preview normals are rebuilt and UV coordinates are omitted."}</p>
        <button className="primary" disabled={!edit || edit.risky || compare}
          onClick={() => edit && act(() => save(edit.output))}>Save copy in Geometry</button>
      </>}
      {step === 2 && <>
        <label>Plane normal<select value={axis} onChange={e => { setAxis(e.target.value as typeof axis); setPath(0); }}>
          <option value="z">Z</option><option value="y">Y</option>
        </select></label>
        <StudyRange label="Height (%)" min={0} max={100} value={percent} change={n => { setPercent(n); setPath(0); }} />
        {slice && slice.paths.length > 0 && <StudyRange label="Path" min={1} max={slice.paths.length} value={pathIndex + 1} change={v => setPath(v - 1)} />}
        <button className="primary" disabled={!path || !!slice?.coplanar || !!slice?.branched || path.points.length > 10000}
          onClick={() => path && act(() => section(path))}>Open path in Curves</button>
      </>}
      {step === 3 && <label>Search budget<select value={budget} onChange={e => setBudget(+e.target.value)}>
        {[1000, 10000, 100000, 500000].map(v => <option key={v} value={v}>{v.toLocaleString()}</option>)}
      </select></label>}
      <label><input type="checkbox" checked={wire} onChange={e => setWire(e.target.checked)} />Wireframe</label>
      <button onClick={() => tools(step === 1 ? "operations" : "analyze")}>{step === 1 ? "Mesh operations" : "Full analysis"}</button>
    </>}>
    <h3>{mesh?.label || "No mesh selected"}{preview && " · Preview"}</h3>
    {job.pending && <div className="study-actions" role="status">Computing… <button onClick={job.cancel}>Cancel calculation</button></div>}
    {job.cancelled && <button onClick={job.retry}>Recalculate</button>}
    {(blocked || job.error || error) && <div role="alert">{blocked || job.error || error}</div>}
    {quality && <Measures values={[
      ["Vertices / faces", vertices + " / " + faces], ["Euler χ", readout(quality.summary.euler)],
      ["Boundary edges", quality.summary.boundaryEdgeCount], ["Nonmanifold edges", quality.summary.nonManifoldEdgeCount],
      ["Degenerate faces", quality.summary.degenerateFaceCount], ["Valid area", readout(quality.summary.area)],
    ]} />}
    {mesh && !blocked && <div className="study-canvas">
      <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={preview ?? mesh} colorMode="solid"
        showOverlayControls={false} wireframe={wire} inspectEnabled={step <= 1}
        onInspectPick={info => {
          const i = info.faceIndex;
          if (i !== undefined && i >= 0 && i < (preview ? edit!.after.faces : faces)) select((preview && edit?.parents?.[i]) ?? i);
        }} overlayPolylineGroups={marked} />
    </div>}
    {quality && <>
      <Measures values={[["Face", face], ["Min angle (°)", readout(quality.angles[face])], ["Mean |H|", readout(quality.H[face])],
        ["Mean K", readout(quality.K[face])], ["∑ K A", readout(quality.integratedK)], ["|∑ K A − 2πχ|", readout(check, 3)]]} />
      <p>Vertex averages for {quality.count} of {faces} faces. Boundary and unreliable estimates are masked.
        The closed-surface Gauss–Bonnet check integrates finite angle defects, including sharp vertices.</p>
      <h3>Minimum angle · counts per 5° interval</h3>
      <AngleBars counts={quality.counts} select={i => select(quality.firstFace[i])} />
      <button onClick={() => act(() => plot(quality.distribution))}>Plot distribution in Graph</button>
    </>}
    {edit && <>
      <p>{edit.affected} {operation === "seams" ? "vertices merged" : operation === "winding" ? "faces reversed" : "source faces selected"}.
        {" "}The original mesh stays unchanged. A preview carries no solid qualification.</p>
      {edit.risky && <div role="alert">The output has degenerate faces or nonmanifold edges. Repair these in Mesh operations.</div>}
      {edit.uvStatus === "seam conflict" && <div role="status">Joined vertices have different texture coordinates.
        The copy will omit UVs. Refine without joining to keep the texture seams.</div>}
      {edit.uvStatus === "invalid" && <div role="status">The input needs one finite UV pair per vertex. The copy will omit UVs.</div>}
      <table><thead><tr><th>Measurement</th><th>Original</th><th>Preview</th></tr></thead>
        <tbody>{([["Vertices", "vertices"], ["Faces", "faces"], ["Valid area", "area"], ["Boundary", "boundaryEdgeCount"],
          ["Nonmanifold", "nonManifoldEdgeCount"], ["Degenerate", "degenerateFaceCount"]] as const).map(([label, key]) =>
          <tr key={key}><td>{label}</td><td>{readout(edit.before[key])}</td><td>{readout(edit.after[key])}</td></tr>)}
          <tr><td>Minimum angle (°)</td><td>{readout(edit.before.metrics.minimumAngleDeg.min)}</td><td>{readout(edit.after.metrics.minimumAngleDeg.min)}</td></tr>
        </tbody></table>
      {edit.output.uvs && <p>{edit.output.uvs.length / 2} UV pairs · {edit.uvStatus}</p>}
    </>}
    {slice && <>
      <Measures values={[[axis + " plane", readout(slice.h)], ["Paths", slice.paths.length], ["Branched", slice.branched],
        ["Coplanar faces", slice.coplanar], ["Isolated hits", slice.isolated]]} />
      {path ? <><Measures values={[["Path", path.closed ? "Closed" : "Open"], ["Length", readout(path.length)],
        ["Loop area", readout(path.area)], ["Segments", path.points.length - 1]]} />
        <p>Area is the magnitude of the signed area of this path alone. Nested loops are measured independently.</p></> :
        <p>No unbranched path at this height.</p>}
      {!!(slice.branched || slice.coplanar) && <div role="alert">Move the plane away from ambiguous branches or coplanar faces before transferring a path.</div>}
      {path && path.points.length > 10000 && <div role="alert">Choose a shorter path for transfer (up to 10,000 points).</div>}
    </>}
    {solid && (evidence ? <>
      <Measures values={[["Solid status", evidence.status], ["Volume", readout(evidence.volume)], ["Shells", evidence.shells.length],
        ["Invalid", evidence.invalid], ["Uncertain", evidence.uncertain], ["Sign tests", evidence.signTests]]} />
      <p>{evidence.method} · {evidence.probeTests} containment tests. {evidence.status === "unresolved" ?
        "Some tests are unresolved. Increase the budget or inspect individual findings." :
        "This result applies only to the current triangles and winding."}</p>
      {evidence.findings.slice(0, 10).map((row, i) => <div key={i} className="study-actions">
        {row.reason} {[row.faceA, row.faceB].map((f, j) => f !== null && f >= 0 && <button key={j} onClick={() => select(f)}>Face {f}</button>)}
      </div>)}
      {!!evidence.shells.length && <table><thead><tr><th>Shell</th><th>Role</th><th>Faces</th><th>Genus</th><th>Depth</th></tr></thead>
        <tbody>{evidence.shells.slice(0, 12).map(s => <tr key={s.id}>
          <td><button onClick={() => select(s.firstFace)}>{s.id}</button></td><td>{s.role}</td><td>{s.faces}</td>
          <td>{readout(s.genus)}</td><td>{readout(s.depth)}</td>
        </tr>)}</tbody></table>}
    </> : <div role="alert">Unverified · {solid.reason}</div>)}
  </StudyDialog>;
}
