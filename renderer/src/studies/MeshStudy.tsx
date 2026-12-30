import { useEffect, useMemo, useState } from "react";
import { SurfaceViewer } from "../components/SurfaceViewer";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import WorkerFactory from "../workers/meshInspectionWorker.ts?worker&inline";
import { isShellCrossingFinding, sectionPath, type MeshStudyPath, type MeshStudyRequest, type MeshStudyResult } from "./meshStudyModel";
import { ProfilePlot, readout } from "./ProfilePlot";
import type { EdgePathTransfer } from "./meshPathStudy";
import { Measures, StudyDialog, StudyRange } from "./StudyDialog";
import type { LinkedProfile, StudyProfile } from "./studyProfile";
import { qualifyClosedMeshVolume, sha256Checksum, structuralHash, type Graph2DMeshStudyRecipe } from "@math3d/core";
import { useStudyJob } from "./useStudyJob";
import { studySnapshotSource, type GuidedStudyEvidence } from "./guidedStudyEvidence";

const steps = ["Quality & curvature", "Refine & repair", "Sections", "Solid check", "Geodesic distances", "Convergence", "Volume by sections", "Topology issues"];
const hints = [
  "Pick a triangle, a minimum-angle bin or a curvature peak. All measurements use the original indices.",
  "Compare a proposed edit with the source. Save a detached copy to Geometry to keep both.",
  "Move a coordinate plane through the mesh. Select a path and send its ordered vertices to Curves.",
  "Check the original triangles for orientation, shell nesting and intersections. Volume requires a valid result.",
  "Choose two vertex IDs. Compare the straight chord, constrained edge route and heat estimate. Probe a route station.",
  "Hold both vertices fixed and split every triangle into four. Inspect changes in distance with each subdivision.",
  "Sample parallel cuts at slab midpoints. Compare their integral with the oriented shell sum, then inspect an individual cut.",
  "Inspect indexed topology findings, select a source triangle and open an available repair preview.",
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

export type MeshStudyResume = { recipe: Graph2DMeshStudyRecipe; location: number };

export function MeshStudy({ mesh, fullSourceFaces, close, section, save, plot, tools, curveStations, openCurveStation, initialStep = 0, resume }: {
  initialStep?: number;
  fullSourceFaces?: number;
  resume?: MeshStudyResume;
  mesh: SurfaceMeshData | null; close: () => void;
  section: (path: MeshStudyPath | EdgePathTransfer) => void; save: (preview: SurfaceMeshData) => void;
  plot: (profile: LinkedProfile) => void; tools: (tab: "analyze" | "operations") => void;
  curveStations?: (face: number) => readonly { parameter: number; fraction: number }[];
  openCurveStation: (fraction: number) => void;
}) {
  const savedPath = resume?.recipe.stage === "path" ? resume.recipe : null;
  const savedCut = resume?.recipe.stage === "volume" ? resume.recipe : null;
  const [step, setStep] = useState(savedPath ? savedPath.levels ? 5 : 4 : savedCut ? 6 : initialStep);
  const [selected, select] = useState<number | null>(resume?.recipe.stage === "quality" ? resume.location : null);
  const [operation, setOperation] = useState<Operation>("refine"), [ring, setRing] = useState(false);
  const [allowShallowCap, setAllowShallowCap] = useState(false);
  const [retainCrossingSelection, setRetainCrossingSelection] = useState(false);
  const [splitAbove, setSplitAbove] = useState("1");
  const [issueGroup, setIssueGroup] = useState("");
  const [issueIndex, setIssueIndex] = useState(0);
  const [issueEdge, setIssueEdge] = useState<string>();
  const [editVertex, setEditVertex] = useState(0);
  const [axis, setAxis] = useState<"z" | "y">(savedCut?.axis ?? "z"), [percent, setPercent] = useState(50);
  const [pathIndex, setPath] = useState(0), [budget, setBudget] = useState(100000);
  const [wire, setWire] = useState(true), [compare, showSource] = useState(false);
  const [start, setStart] = useState(savedPath?.start ?? mesh?.indices?.[0] ?? 0);
  const [end, setEnd] = useState(savedPath?.end ?? (mesh?.indices?.at(-1) === start ? mesh?.indices?.[1] : mesh?.indices?.at(-1)) ?? 2);
  const [endpoint, pickEndpoint] = useState<"start" | "end">("start");
  const [factor, setFactor] = useState(savedPath?.factor ?? 1), [levels, setLevels] = useState(savedPath?.levels || 2);
  const [station, setStation] = useState(savedPath || savedCut ? resume!.location : 0);
  const [slabs, setSlabs] = useState(savedCut?.slabs ?? 16);
  const [error, setError] = useState("");
  const vertices = (mesh?.positions.length ?? 0) / 3, faces = (mesh?.indices?.length ?? vertices) / 3;
  const sourceFace = Math.min(Math.max(0, faces - 1), selected ?? 0);
  const simplify = operation === "planar-simplify" || operation === "crease-simplify";
  const vertexOperation = simplify || operation === "split-vertex";
  const editFace = step === 1 && !vertexOperation && !["seams", "degenerate", "duplicate"].includes(operation) ? sourceFace : 0;
  const blocked = fullSourceFaces !== undefined
    ? `This display preview has ${faces.toLocaleString()} of ${fullSourceFaces.toLocaleString()} source faces. Open the full mesh source before running a scientific study.`
    : !mesh || !faces ? "Open a preset, a file or a Geometry object in Mesh to begin."
    : faces > 50000 || vertices > 150000 ? "This interactive study supports up to 50,000 faces and 150,000 vertices. Use the full Mesh tools for larger data." : "";
  const request = useMemo<MeshStudyRequest | null>(() => {
    if (!mesh || blocked) return null;
    const source = { label: mesh.label, positions: mesh.positions, indices: mesh.indices };
    if (step === 1) return { source: { ...source, uvs: mesh.uvs }, stage: "edit", operation, ring, face: editFace,
      ...(vertexOperation && { source: { ...source, uvs: mesh.uvs, normals: mesh.normals }, vertex: editVertex }),
      ...(operation === "duplicate" && { source: { ...source, uvs: mesh.uvs, normals: mesh.normals } }),
      ...(operation === "adaptive-refine" && { source: { ...source, uvs: mesh.uvs, normals: mesh.normals }, splitAbove: Number(splitAbove) }),
      ...(operation === "cap" && { capBudget: budget, issueEdge, allowShallowCap }),
      ...(operation === "remove-crossing-shell" && { source: { ...source, uvs: mesh.uvs, normals: mesh.normals }, capBudget: budget, retainCrossingSelection }),
      ...(operation === "nonmanifold" && { issueEdge }) };
    if (step === 2) return { source, stage: "slice", axis, fraction: percent / 100 };
    if (step === 3) return { source, stage: "solid", budget };
    if (step === 6) return { source, stage: "volume", axis, slabs };
    if (step === 7) return { source, stage: "issues" };
    if (step >= 4) return { source, stage: "path", start, end, factor, levels: step === 5 ? levels : 0 };
    return { source, stage: "quality" };
  }, [mesh, blocked, step, operation, ring, editFace, axis, percent, budget, start, end, factor, levels, slabs, vertexOperation, editVertex, issueEdge, allowShallowCap, splitAbove, retainCrossingSelection]);
  const [lastQuality, setLastQuality] = useState<{
    mesh: SurfaceMeshData; result: Extract<MeshStudyResult, { stage: "quality" }>; elapsedMs: number;
  }>();
  const cachedQuality = request?.stage === "quality" && lastQuality?.mesh === mesh ? lastQuality : undefined;
  const job = useStudyJob<MeshStudyResult>(WorkerFactory, cachedQuality ? null : request);
  useEffect(() => {
    if (mesh && job.result?.stage === "quality") setLastQuality({ mesh, result: job.result, elapsedMs: job.elapsedMs });
  }, [mesh, job.result, job.elapsedMs]);
  useEffect(() => {
    setLastQuality(previous => previous?.mesh === mesh ? previous : undefined);
  }, [mesh]);
  const result = cachedQuality?.result ?? job.result;
  const quality = result?.stage === "quality" ? result : null;
  const issues = result?.stage === "issues" ? result.groups.filter(group => group.total) : null;
  const group = issues?.find(item => item.label === issueGroup) ?? issues?.[0];
  const issue = group?.items[issueIndex] ?? group?.items[0];
  const issueFace = selected != null && issue?.faces.includes(selected) ? selected : issue?.faces[0];
  const edit = result?.stage === "edit" ? result : null;
  const slice = result?.stage === "slice" ? result : null;
  const solid = result?.stage === "solid" ? result : null;
  const distance = result?.stage === "path" ? result : null;
  const volume = result?.stage === "volume" ? result.volume : null;
  const cut = volume?.rows[station];
  const route = distance?.route;
  const index = Math.min(station, (distance?.profile.x.length ?? 1) - 1);
  const measurement = distance?.rows[step === 5 ? index : 0];
  const evidence = solid?.report;
  const face = selected == null && quality && quality.worst >= 0 ? quality.worst : sourceFace;
  const stations = quality ? curveStations?.(face) : undefined;
  const path = useMemo(() => slice && sectionPath(slice, pathIndex), [slice, pathIndex]);
  const preview = edit && !compare ? edit.output : null;
  const marked = useMemo(() => {
    if (!mesh || blocked) return null;
    if (step === 7) {
      const line = issue?.vertices?.map(vertex => ({
        x: mesh.positions[3 * vertex], y: mesh.positions[3 * vertex + 1], z: mesh.positions[3 * vertex + 2],
      }));
      return [
        { lines: issueFace === undefined ? [] : [outline(mesh, issueFace)], color: 0xed5b25, opacity: 1, renderOrder: 950, widthPixels: 4 },
        { lines: line ? [line] : [], color: 0x0087ff, opacity: 1, renderOrder: 951, widthPixels: 5 },
      ];
    }
    if (step >= 4) {
      if (!route) return null;
      const segment = Math.min(index, route.points.length - 2);
      return [
        { lines: [route.points], color: 0xec5a12, opacity: 1, renderOrder: 950, widthPixels: 4 },
        { lines: [route.points.slice(segment, segment + 2)], color: 0x0087ff, opacity: 1, renderOrder: 951, widthPixels: 7 },
      ];
    }
    const rim = edit?.cap?.loop.vertices;
    const simplifyRim = edit?.simplified?.rim;
    const boundary = simplifyRim ?? rim;
    const lines = boundary ? [[...boundary, boundary[0]].map(vertex => ({
      x: mesh.positions[3 * vertex], y: mesh.positions[3 * vertex + 1], z: mesh.positions[3 * vertex + 2],
    }))] : step === 2 ? path ? [path.points] : [] :
      step === 3 && selected === null ? [] : [outline(mesh, face)];
    return [{ lines, color: 0xed5b25, opacity: 1, renderOrder: 950, widthPixels: 4 }];
  }, [step, mesh, blocked, face, path, selected, route, index, edit?.cap, edit?.simplified, issue, issueFace]);
  const check = quality?.integratedK != null && quality.summary.euler != null ?
    Math.abs(quality.integratedK - 2 * Math.PI * quality.summary.euler) : null;
  function change(i: number) {
    if (quality) select(face);
    showSource(false); setStation(0); setError(""); setStep(i);
  }
  function act(fn: () => void) {
    try { fn(); } catch (e) { setError((e as Error).message); }
  }
  function publish(profile: StudyProfile, recipe: Graph2DMeshStudyRecipe) {
    if (!result) return;
    const locations = quality ? quality.firstFace.map(i => i < 0 ? null : i) : profile.x.map((_, i) => i);
    if (quality && Number.isFinite(quality.angles[face])) {
      const bin = Math.max(0, Math.min(11, Math.floor(quality.angles[face] / 5)));
      if (locations[bin] !== null) locations[bin] = face;
    }
    const initial = quality ? locations.indexOf(face) : Math.min(station, profile.x.length - 1);
    plot({ ...profile, source: "Mesh analysis", meshStudy: recipe, revisionKey: result.fingerprint,
      locations, initial: initial < 0 ? null : initial });
  }
  const { source: _source, ...settings } = request ?? { source: null };
  const volumeQualification = volume && qualifyClosedMeshVolume(volume);
  const report = result && {
    mesh: mesh?.label, fingerprint: result.fingerprint, vertices, faces, settings,
    face: result.stage === "issues" ? issueFace ?? null : face,
    units: { length: "scene-unit", angle: "deg", volume: "scene-unit³" },
    ...(quality && { summary: quality.summary, angles: quality.distribution, integratedK: quality.integratedK,
      gaussBonnetResidual: check, usableFaces: quality.count, maximumMeanFace: quality.peak,
      minimumGaussianFace: quality.minK, maximumGaussianFace: quality.maxK, curvatureQualification: quality.curvatureQualification,
      probe: { minimumAngleDeg: quality.angles[face], meanAbsoluteH: quality.H[face], meanK: quality.K[face] } }),
    ...(result.stage === "issues" && { groups: result.groups, selection: { group: group?.label, issue: issue?.label, face: issueFace } }),
    ...(edit && { before: edit.before, after: edit.after, affected: edit.affected, risky: edit.risky, parents: edit.parents,
      uvStatus: edit.uvStatus, windingRisk: edit.windingRisk, cap: edit.cap, refinementDrift: edit.refinementDrift,
      simplification: edit.simplified, vertexSplit: edit.vertexSplit, shellRemoval: edit.shellRemoval }),
    ...(slice && { slice, pathIndex }), ...(solid && { solidResult: evidence, reason: solid.reason }),
    ...(volume && { volume, slabIndex: station, qualification: "diagnostic only", volumeQualification }),
    ...(distance && { distances: distance.rows, profile: distance.profile, station: index,
      vertexIds: route?.ids, pathMethod: route?.method, reason: distance.reason }),
  };
  const reportEvidence = request && result && mesh ? (): GuidedStudyEvidence => {
    const { uvs, normals } = request.source;
    const hash = (values: Float32Array | null | undefined) => values ?
      sha256Checksum(new Uint8Array(values.buffer, values.byteOffset, values.byteLength)) : null;
    const fingerprint = uvs || normals ? structuralHash({ geometry: result.fingerprint, uv: hash(uvs), normal: hash(normals) }) : result.fingerprint;
    const methods = { quality: "indexed mesh quality and discrete curvature", edit: "indexed mesh edit preview", issues: "indexed topology and face quality",
      slice: "triangle-plane intersections", solid: "indexed shell validity", path: "edge path and heat distance",
      volume: "section quadrature and oriented shell volume" };
    const warnings = [solid?.reason, distance?.reason, ...(distance?.rows.map(row => row.warning) ?? []),
      distance?.rows.some(row => row.outside) ? "Some heat distance estimates fall outside their chord and edge bounds." : null,
      edit?.risky ? "The edit preview did not pass its save checks." : null,
      volumeQualification?.midpointStatus === "withheld" ? "The midpoint estimate is withheld because the section coverage or shell is unresolved." : null,
      quality && quality.count < faces ? "Unreliable or boundary curvature estimates are masked." : null]
      .filter((warning): warning is string => !!warning);
    return {
      source: studySnapshotSource(`mesh:${result.fingerprint}`, fingerprint),
      status: warnings.length || evidence?.status === "unresolved" ? "heuristic" : "numerical",
      method: volumeQualification?.method ?? methods[result.stage],
      coordinateFrame: volumeQualification?.coordinateFrame ?? "coordinates of the input mesh buffers",
      units: { length: "scene-unit", angle: "deg", area: "scene-unit²", volume: "scene-unit³" },
      settings: { ...settings, selectedFace: result.stage === "issues" ? issueFace ?? null : face }, warnings, elapsedMs: cachedQuality?.elapsedMs ?? job.elapsedMs,
      ...(measurement?.qualification && { tolerance: { relative: measurement.qualification.residualLimit } }),
      coverage: { vertices, faces, faceBudget: 50000, vertexBudget: 150000,
        ...(issues && { findings: issues.reduce((count, item) => count + item.total, 0),
          listedFindings: issues.reduce((count, item) => count + item.items.length, 0) }),
        ...(quality && { usableCurvatureFaces: quality.count, curvatureQualification: quality.curvatureQualification }),
        ...(edit?.cap && { checkedPairs: edit.cap.coverage.checkedPairs, totalPairs: edit.cap.coverage.totalPairs,
          finishedCrossingCheck: edit.cap.coverage.complete }),
        ...(edit?.simplified && { removedVertex: edit.simplified.removedVertex, replacedFaces: edit.simplified.sourceFaces.length }),
        ...(edit?.shellRemoval && { shellRemoval: edit.shellRemoval }),
        ...(slice && { paths: slice.paths.length, branched: slice.branched, coplanar: slice.coplanar }),
        ...(evidence && { solidStatus: evidence.status, unresolved: evidence.uncertain, containmentTests: evidence.probeTests }),
        ...(distance && { computedLevels: distance.rows.length }),
        ...(volume && volumeQualification && { slabCount: volume.rows.length, volumeQualification }) },
    };
  } : undefined;
  return <StudyDialog module="Mesh" title="Mesh inspection" steps={steps} index={step} change={change}
    close={close} report={report} evidence={reportEvidence} hint={hints[step]} controls={<>
      {step <= 1 && !blocked && (step === 1 && vertexOperation ?
        <StudyRange label={simplify ? "Interior vertex" : "Pinched vertex"} min={0} max={vertices - 1} value={editVertex} change={setEditVertex} /> :
        <StudyRange label="Source face" min={0} max={faces - 1} value={face} change={value => { setIssueEdge(undefined); select(value); }} />)}
      {step === 0 && quality && <div className="study-actions">
        <button disabled={quality.worst < 0} onClick={() => select(quality.worst)}>Smallest angle</button>
        <button disabled={quality.peak < 0} onClick={() => select(quality.peak)}>Peak |H|</button>
        <button disabled={quality.minK < 0} onClick={() => select(quality.minK)}>Minimum K</button>
        <button disabled={quality.maxK < 0} onClick={() => select(quality.maxK)}>Maximum K</button>
      </div>}
      {step === 1 && <>
        <label>Operation<select value={operation} onChange={e => { setOperation(e.target.value as Operation); setIssueEdge(undefined); setError(""); }}>
          <option value="refine">Conforming split</option>
          <option value="adaptive-refine">Split long edges</option>
          <option value="winding">Repair shell winding</option>
          <option value="seams">Join identical vertices</option>
          <option value="cap">Cap planar boundary</option>
          <option value="degenerate">Remove degenerate faces</option>
          <option value="duplicate">Remove same-winding duplicate faces</option>
          <option value="nonmanifold">Remove selected nonmanifold face</option>
          <option value="remove-crossing-shell">Remove selected crossing shell</option>
          <option value="split-vertex">Split pinched vertex</option>
          <option value="planar-simplify">Simplify planar vertex</option>
          <option value="crease-simplify">Simplify straight crease vertex</option>
        </select></label>
        {(operation === "refine" || operation === "adaptive-refine") && <label><input type="checkbox" checked={ring} onChange={e => setRing(e.target.checked)} />Include edge neighbors</label>}
        {operation === "adaptive-refine" && <label>Split edges longer than (u)<input type="number" min="0" step="any" value={splitAbove} onChange={e => setSplitAbove(e.target.value)} /></label>}
        {operation === "cap" && <label><input type="checkbox" checked={allowShallowCap} onChange={e => setAllowShallowCap(e.target.checked)} />Allow a shallow nonplanar boundary</label>}
        <label><input type="checkbox" checked={compare} onChange={e => showSource(e.target.checked)} />Show original</label>
        <p>{operation === "winding" ? "Orients the selected shell consistently. Check the outward direction separately." :
          operation === "seams" ? "Joins exactly coincident positions. Separate shells can become connected." :
          operation === "cap" ? (allowShallowCap
            ? "Pick a closed boundary of 3–12 edges with a simple projection and a warp within 10% of the loop scale."
            : "Pick a face touching a closed boundary of 3–12 edges. Planarity is checked within one millionth of the loop scale.") :
          operation === "degenerate" ? "Removes faces whose double area is at most 32 × machine epsilon × longest edge squared." :
          operation === "duplicate" ? "Keeps the first indexed triangle in each same-winding group and checks the result for topology defects." :
          operation === "nonmanifold" ? "Pick which face to remove from an edge shared by three triangles." :
          operation === "remove-crossing-shell" ? "Pick a face on the shell involved in every crossing or overlap. The retained mesh must pass the Solid check." :
          operation === "split-vertex" ? "Choose a vertex shared by two to eight open fans or two to eight closed fans. Each additional fan receives a coincident vertex with the same attributes." :
          operation === "planar-simplify" ? "Choose a flat interior vertex with 3–12 triangles and a convex rim. The preview compares rim triangulations and preserves affine attributes." :
          operation === "crease-simplify" ? "Choose an interior vertex on a straight crease between two flat, convex patches. The preview keeps the crease, rim and affine attributes." :
          operation === "adaptive-refine" ? "One pass splits long edges across shared neighbors. When two edges split, the interior diagonal favors a larger minimum angle. Positions stay on the original triangulation. New vertices interpolate UVs and supplied normals." :
          "Split the patch and its shared edges. New vertices interpolate compatible UV pairs."}</p>
        <button className="primary" disabled={!edit || edit.risky || compare}
          onClick={() => edit && act(() => save(edit.output))}>Save copy in Geometry</button>
      </>}
      {(step === 2 || step === 6) && <>
        <label>Plane normal<select value={axis} onChange={e => { setAxis(e.target.value as typeof axis); setPath(0); }}>
          <option value="z">Z</option><option value="y">Y</option>
        </select></label>
      </>}
      {step === 2 && <>
        <StudyRange label="Height (%)" min={0} max={100} value={percent} change={n => { setPercent(n); setPath(0); }} />
        {slice && slice.paths.length > 0 && <StudyRange label="Path" min={1} max={slice.paths.length} value={pathIndex + 1} change={v => setPath(v - 1)} />}
        <button className="primary" disabled={!path || !!slice?.coplanar || !!slice?.branched || path.points.length > 10000}
          onClick={() => path && act(() => section(path))}>Open path in Curves</button>
        <button onClick={() => change(6)}>Integrate parallel sections</button>
      </>}
      {(step === 3 || (step === 1 && (operation === "cap" || operation === "remove-crossing-shell"))) && <label>Search budget<select value={budget} onChange={e => setBudget(+e.target.value)}>
        {[1000, 10000, 100000, 500000].map(v => <option key={v} value={v}>{v.toLocaleString()}</option>)}
      </select></label>}
      {step === 1 && operation === "remove-crossing-shell" && <label><input type="checkbox" checked={retainCrossingSelection}
        onChange={e => setRetainCrossingSelection(e.target.checked)} />Keep selected shell and remove its crossing neighbors</label>}
      {step === 6 && !blocked && <>
        <label>Slabs<select value={slabs} onChange={e => { setSlabs(+e.target.value); setStation(0); }}>
          {[16, 32, 64].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <button disabled={!cut} onClick={() => {
          setPercent(100 * (station + .5) / slabs); setPath(0); change(2);
        }}>Inspect this cut</button>
        <button disabled={!volume?.rows.some(row => row.area != null)}
          onClick={() => result?.stage === "volume" && act(() => publish(result.profile, { stage: "volume", axis, slabs }))}>Plot sections in Graph</button>
        <button onClick={() => change(3)}>Check solid qualification</button>
      </>}
      {(step === 4 || step === 5) && !blocked && <>
        <StudyRange label="Start vertex" min={0} max={vertices - 1} value={start} change={n => { setStart(n); setStation(0); }} />
        <StudyRange label="End vertex" min={0} max={vertices - 1} value={end} change={n => { setEnd(n); setStation(0); }} />
        <button onClick={() => { setStart(end); setEnd(start); setStation(0); }}>Reverse endpoints</button>
        {step === 4 && <label>Pick vertex in viewer<select value={endpoint} onChange={e => pickEndpoint(e.target.value as typeof endpoint)}>
          <option value="start">Start</option><option value="end">End</option></select></label>}
        <StudyRange label="Heat time factor" min={.25} max={4} step={.25} value={factor} change={setFactor} />
        {step === 5 && <StudyRange label="Subdivisions" min={1} max={3} value={levels} change={setLevels} />}
        <p>Native solver limit of 10,000 vertices and triangles per level. The source mesh stays unchanged.</p>
        {route && distance && <button className="primary" disabled={!route.length}
          onClick={() => act(() => section({ start, end, fingerprint: distance.fingerprint, points: route.points,
            length: route.length, fraction: distance.profile.x[index] / route.length }))}>Open edge path in Curves</button>}
        {distance && <button disabled={distance.profile.x.length < 2 || !measurement?.edge}
          onClick={() => act(() => publish(distance.profile, { stage: "path", start, end, factor, levels: step === 5 ? levels : 0 }))}>
          {step === 5 ? "Plot convergence in Graph" : "Plot distances in Graph"}</button>}
      </>}
      <label><input type="checkbox" checked={wire} onChange={e => setWire(e.target.checked)} />Wireframe</label>
      <button onClick={() => tools(step === 1 ? "operations" : "analyze")}>{step === 1 ? "Mesh operations" : "Full analysis"}</button>
    </>}>
    <h3>{mesh?.label || "No mesh selected"}{preview && " · Preview"}</h3>
    {job.pending && <div className="study-actions">
      <span role="status">{job.progress ?? "Waiting for calculation"}</span>
      <button onClick={job.cancel}>Cancel calculation</button>
    </div>}
    {job.cancelled && <button onClick={job.retry}>Recalculate</button>}
    {(blocked || job.error || error) && <div role="alert">{blocked || job.error || error}</div>}
    {quality && <Measures values={[
      ["Vertices / faces", vertices + " / " + faces], ["Euler χ", readout(quality.summary.euler)],
      ["Boundary edges", quality.summary.boundaryEdgeCount], ["Nonmanifold edges", quality.summary.nonManifoldEdgeCount],
      ["Degenerate faces", quality.summary.degenerateFaceCount], ["Valid area", readout(quality.summary.area)],
    ]} />}
    {distance && measurement && <>
      <Measures values={[["Chord (u)", readout(measurement.chord)], ["Shortest edge path (u)", readout(measurement.edge)],
        ["Heat estimate (u)", readout(measurement.heat)], ["Heat residual", readout(measurement.heatResidual, 3)],
        ["Poisson residual", readout(measurement.poissonResidual, 3)]]} />
      {measurement.warning && <div role="status">Heat estimate unavailable. {measurement.warning}</div>}
      {measurement.qualification && <small>{measurement.qualification.operation} · {measurement.usedFaces} resolved heat gradients ·
        {" "}{measurement.flatFaces} below the relative gradient floor.</small>}
      {distance.reason && <div role="status">{distance.reason}</div>}
      {!!measurement.outside && <div role="alert">{measurement.outside} heat estimates fall outside chord and edge bounds.</div>}
      {measurement.edge != null && <ProfilePlot profile={distance.profile} index={index} onPick={setStation}
        label={step === 5 ? "Subdivision level" : "Path station"} />}
      {route && <p>Vertex {route.ids[index]} of the orange route. Blue marks the adjacent edge.
        The edge length bounds the surface distance from above. The heat method estimates distance across faces.</p>}
      {step === 5 && <>
        <p>Midpoints stay on the same triangles. Subdivision preserves edge directions, so the edge path can stay
          longer than the geodesic. A small change between levels alone does not establish accuracy.</p>
        <table><thead><tr><th>Level</th><th>Faces</th><th>Edge (u)</th><th>Heat (u)</th><th>|Δ heat|</th></tr></thead>
          <tbody>{distance.rows.map((r, i) => {
            const prior = distance.rows[i - 1]?.heat;
            return <tr key={i}><td><button aria-current={i === index ? "step" : undefined} onClick={() => setStation(i)}>{i}</button></td>
              <td>{r.faces}</td><td>{readout(r.edge)}</td><td>{readout(r.heat)}</td>
              <td>{readout(r.heat == null || prior == null ? null : Math.abs(r.heat - prior))}</td></tr>;
          })}</tbody>
        </table>
      </>}
    </>}
    {result?.stage === "volume" && volume && <>
      <Measures values={[["Oriented shell (u³)", readout(volume.shell.volume, 9)],
        ["Midpoint estimate (u³)", readout(volume.volume, 9)], ["Absolute difference", readout(volume.difference, 4)],
        ["Slab width (u)", readout(volume.width)]]} />
      <p>Net areas account for nested holes. A missing cut invalidates the integral. Agreement does not certify a solid.</p>
      {volume.shell.problems.length > 0 && <div role="alert">{volume.shell.problems.join(" ")}</div>}
      {cut && <>
        <ProfilePlot profile={result.profile} index={station} onPick={setStation} label="Section midpoint" />
        <Measures values={[["Cut", cut.status], ["Paths", cut.paths], ["Holes", cut.holes],
          ["Net area (u²)", readout(cut.area)], ["Contribution (u³)", readout(cut.contribution)]]} />
        {volume.volume == null && <div role="alert">Incomplete integration. Inspect the unresolved cuts before interpreting volume.</div>}
      </>}
    </>}
    {group && issue && <>
      <label>Issue type<select value={group.label} onChange={e => { setIssueGroup(e.target.value); setIssueIndex(0); select(null); }}>
        {issues?.map(item => <option key={item.label} value={item.label}>{item.label} ({item.total})</option>)}
      </select></label>
      <label>Finding<select value={group.items.indexOf(issue)} onChange={e => { setIssueIndex(Number(e.target.value)); select(null); }}>
        {group.items.map((item, i) => <option key={i} value={i}>{item.label}</option>)}
      </select></label>
      <p>Showing {group.items.length} of {group.total} findings. {issue.incidentCount !== undefined &&
        `${issue.faces.length} of ${issue.incidentCount} incident faces are available for inspection.`}</p>
      {issue.faces.length > 0 && <div className="study-actions" role="group" aria-label="Incident source faces">
        {issue.faces.map(ordinal => <button key={ordinal} aria-pressed={ordinal === issueFace} onClick={() => select(ordinal)}>Face {ordinal}</button>)}
      </div>}
      {issue.repair && issueFace !== undefined ? <button onClick={() => {
        if (issue.repair === "split-vertex" && issue.vertices) setEditVertex(issue.vertices[0]);
        select(issueFace); setIssueEdge(issue.edge); setOperation(issue.repair!); change(1);
      }}>Open repair preview</button> : <p>This finding is available for inspection.</p>}
    </>}
    {issues?.length === 0 && <p>No indexed topology issues in the inspected categories.</p>}
    {mesh && !blocked && (step < 5 || step === 7) && <div className="study-canvas">
      <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={preview ?? mesh} colorMode="solid"
        showOverlayControls={false} wireframe={wire} inspectEnabled={step <= 1 || step === 4}
        onInspectPick={info => {
          if (step === 4) {
            const vertex = info.vertexIndex ?? info.index;
            if (Number.isInteger(vertex) && vertex >= 0 && vertex < vertices) {
              (endpoint === "start" ? setStart : setEnd)(vertex);
              pickEndpoint(endpoint === "start" ? "end" : "start");
              setStation(0);
            }
            return;
          }
          const i = info.faceIndex;
          if (i !== undefined && i >= 0 && i < (preview ? edit!.after.faces : faces)) {
            const parent = preview && edit?.parents ? edit.parents[i] : i;
            if (parent != null) { setIssueEdge(undefined); select(parent); }
          }
        }} overlayPolylineGroups={marked} />
    </div>}
    {quality && <>
      <Measures values={[["Face", face], ["Min angle (°)", readout(quality.angles[face])], ["Mean |H|", readout(quality.H[face])],
        ["Mean K", readout(quality.K[face])], ["∑ K A", readout(quality.integratedK)], ["|∑ K A − 2πχ|", readout(check, 3)]]} />
      {stations?.length ? <div className="study-actions" role="group" aria-label="Source Curve stations">
        {stations.map(({ parameter, fraction }) => <button key={parameter} onClick={() => openCurveStation(fraction)}>
          Show Curve at t = {readout(parameter, 10)}
        </button>)}
      </div> : mesh?.source.kind === "derivedCurve" && <p>Source Curve station mapping is unavailable for this mesh revision.</p>}
      <p>Vertex averages for {quality.count} of {faces} faces. Boundary and unreliable estimates are masked.
        The closed-surface Gauss–Bonnet check integrates finite angle defects, including sharp vertices.</p>
      <h3>Minimum angle · counts per 5° interval</h3>
      <AngleBars counts={quality.counts} select={i => select(quality.firstFace[i])} />
      <button onClick={() => act(() => publish(quality.distribution, { stage: "quality" }))}>Plot distribution in Graph</button>
    </>}
    {edit && <>
      <p>{edit.affected} {operation === "seams" ? "vertices merged" : simplify ? "interior vertex removed" : operation === "winding" ? "faces reversed" :
        operation === "cap" ? "cap faces added" : operation === "split-vertex" ? "faces assigned to coincident vertices" :
          ["degenerate", "duplicate", "nonmanifold", "remove-crossing-shell"].includes(operation) ? "faces removed" : "source faces selected"}.</p>
      {edit.topologyRisk && <div role="alert">Resolve degenerate faces, duplicate faces or nonmanifold edges or vertices before saving.</div>}
      {edit.windingRisk && <div role="alert">The preview introduces an inconsistent shared-edge winding.</div>}
      {edit.vertexSplit && <ul aria-label="Split fan source mappings">{edit.vertexSplit.duplicates.map(({ vertex, faces }) => <li key={vertex}>
        Vertex {vertex} copies the position and attributes of source vertex {edit.vertexSplit!.vertex}. Faces {faces.join(", ")} keep their original face IDs.
      </li>)}</ul>}
      {edit.shellRemoval && <Measures values={[["Removed shell first faces", edit.shellRemoval.removedShellFirstFaces.join(", ")],
        ["Resolved source pairs", edit.shellRemoval.sourcePairs], ["Retained solid volume (u³)", readout(edit.shellRemoval.retainedVolume)]]} />}
      {edit.simplified && <>
        <p>Source faces {edit.simplified.sourceFaces.join(", ")} map to preview faces {edit.simplified.replacementFaces.join(", ")}.</p>
        {edit.simplified.crease && <p>Preserved crease between source vertices {edit.simplified.crease.sourceVertices.join(" and ")}
          {" · "}{readout(edit.simplified.crease.dihedralDegrees)}°.</p>}
        <Measures values={[["Original → preview maximum sampled distance (u)", readout(edit.simplified.sourceToPreview)],
          ["Preview → original maximum sampled distance (u)", readout(edit.simplified.previewToSource)]]} />
        <p>Distances sample the patch vertices and triangle centroids.</p>
      </>}
      {edit.cap && <div role={edit.risky ? "alert" : "status"}>
        {edit.cap.coverage.checkedPairs} / {edit.cap.coverage.totalPairs} cap and source face pairs checked.
        {edit.cap.relativeWarp > 1e-6 && ` Relative rim warp ${readout(100 * edit.cap.relativeWarp)}%.`}
        {!edit.cap.coverage.complete && " Increase the search budget to finish the check."}
        {!!edit.cap.coverage.count && " The cap crosses the source."}
        {!!edit.cap.coverage.coplanarOverlap.count && " The cap overlaps a coplanar source face."}
      </div>}
      {edit.uvStatus === "seam conflict" && <div role="status">Joined vertices have different texture coordinates.
        The copy will omit UVs. Refine without joining to keep the texture seams.</div>}
      {edit.uvStatus === "invalid" && <div role="status">The input needs one finite UV pair per vertex. The copy will omit UVs.</div>}
      <table><thead><tr><th>Measurement</th><th>Original</th><th>Preview</th></tr></thead>
        <tbody>{([["Vertices", "vertices"], ["Faces", "faces"], ["Valid area (u²)", "area"], ["Oriented shell volume (u³)", "orientedVolume"],
          ["Boundary", "boundaryEdgeCount"],
          ["Nonmanifold edges", "nonManifoldEdgeCount"], ["Nonmanifold vertices", "nonManifoldVertexCount"],
          ["Duplicate faces", "duplicateFaceCount"], ["Degenerate faces", "degenerateFaceCount"],
          ["Winding conflicts", "windingConflictEdgeCount"]] as const).map(([label, key]) =>
          <tr key={key}><td>{label}</td><td>{readout(edit.before[key])}</td><td>{readout(edit.after[key])}</td></tr>)}
          <tr><td>Minimum angle (°)</td><td>{readout(edit.before.metrics.minimumAngleDeg.min)}</td><td>{readout(edit.after.metrics.minimumAngleDeg.min)}</td></tr>
        </tbody></table>
      <p>Oriented volume measures one closed, consistently wound shell. Use Solid validity to check intersections and containment.</p>
      {edit.refinementDrift && <>
        <Measures values={[["Original → preview maximum sampled distance (u)", readout(edit.refinementDrift.sourceToPreview)],
          ["Preview → original maximum sampled distance (u)", readout(edit.refinementDrift.previewToSource)]]} />
        <p>Samples use vertices and face centers within each split face and its children.</p>
        {edit.refinementDrift.nonAlignedChildren > 0 && <div role="alert">
          {edit.refinementDrift.nonAlignedChildren} child faces have perpendicular or reversed orientation relative to their original face.
        </div>}
      </>}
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
      {selected !== null && evidence.findings.some(row => isShellCrossingFinding(row.reason) &&
        (row.faceA === selected || row.faceB === selected)) && <button onClick={() => {
        setRetainCrossingSelection(false); setOperation("remove-crossing-shell"); change(1);
      }}>Preview removing selected crossing shell</button>}
      {!!evidence.shells.length && <table><thead><tr><th>Shell</th><th>Role</th><th>Faces</th><th>Genus</th><th>Depth</th></tr></thead>
        <tbody>{evidence.shells.slice(0, 12).map(s => <tr key={s.id}>
          <td><button onClick={() => select(s.firstFace)}>{s.id}</button></td><td>{s.role}</td><td>{s.faces}</td>
          <td>{readout(s.genus)}</td><td>{readout(s.depth)}</td>
        </tr>)}</tbody></table>}
    </> : <div role="alert">Unverified · {solid.reason}</div>)}
  </StudyDialog>;
}
