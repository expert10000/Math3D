import { useState, useMemo, useEffect } from "react";
import { analyzeCurveDifferentialGeometry, type AnyCurve } from "@math3d/core";
import { selectionChannel } from "../journeys/liveSelection";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { prepareSweepJourney } from "../journeys/nativeSweep";
import { sweepJourney } from "../journeys/nativeSweep";
import WorkerFactory from "../workers/meshInspectionWorker.ts?worker&inline";
import type { MeshStudyResult } from "./meshStudyModel";
import { qualityProfile, type LinkedProfile } from "./studyProfile";
import { useStudyJob } from "./useStudyJob";
import { ProfilePlot, readout } from "./ProfilePlot";

type Props = {
  curve: AnyCurve | null;
  startGroup?: (rows: ReturnType<ReturnType<typeof prepareSweepJourney>["profileStations"]>) => void;
  route: ReturnType<typeof prepareSweepJourney>;
  mesh: SurfaceMeshData | null;
  definition: CanonicalCurveDefinition;
  face: number;
  select: (face: number) => void;
  source: (fraction: number) => void;
  publish: (profile: LinkedProfile) => void;
  keep: () => void;
  exit: () => void;
};

/** One borrowed Mesh adapter. The worker never owns the viewer or edits the scene. */
export function SweepJourneyBar({route, mesh, curve, definition, face, select, source, publish, keep, exit, startGroup}: Props) {
  const job = useStudyJob<MeshStudyResult>(WorkerFactory, mesh ? route.request : null);
  const [error, setError] = useState("");
  const act = (action: () => void) => {
    try { setError(""); action(); }
    catch (e) { setError((e as Error).message); }
  };
  const report = job.result?.stage === "quality" ? job.result : null;
  const [profiles, showProfiles] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const rows = useMemo(() => profiles && mesh && report && report.fingerprint === route.fingerprint
    ? route.profileStations(report) : [], [route, profiles, mesh, report]);
  const x = useMemo(() => rows.map(row => row.parameter), [rows]);
  const curvature = useMemo(() => x.length && curve ? analyzeCurveDifferentialGeometry(curve,{parameters:x}).points
    .map(p => p.regularity === "regular" ? p.curvature : null) : x.map(()=>null), [curve,x]);
  const bus = useMemo(() => selectionChannel(route.revision, p => p.kind === "sample" && Number.isInteger(p.index) && !!rows[p.index]), [route,rows]);
  useEffect(() => bus.subscribe(({pick}) => {
    if (pick.kind === "sample") { setCursor(rows[pick.index].parameter); select(rows[pick.index].face); }
  }), [bus, rows, select]);
  let problem = job.error;
  let choices: ReturnType<typeof route.choices> = [];
  if (mesh && report) {
    try { choices = route.choices(report, face); }
    catch (e) { problem = (e as Error).message; }
  }
  const count = (mesh?.indices?.length ?? 0) / 3;
  return <div data-testid="sweep-journey" className="body-flow native-flow" data-journey="active">
    <nav aria-label="Sweep Journey">
      <strong>{sweepJourney.steps[2].label} · {definition.identity.label}</strong>
      {mesh ? <>
        <label>Face <input type="number" min={0} max={count - 1} aria-label="Sweep face"
          value={face} onChange={e => {
            const next = e.target.valueAsNumber;
            if (Number.isInteger(next) && next >= 0 && next < count) { setError(""); select(next); }
          }} /></label>
        {job.pending && <><span role="status">{job.progress || "Checking Mesh…"}</span>
          <button onClick={job.cancel}>Cancel inspection</button></>}
        {(job.cancelled || job.error) && <button onClick={job.retry}>Retry inspection</button>}
        {report && !!choices.length && <>
          <span role="status">Minimum angle {readout(report.angles[face])}°</span>
          <button className="flow-next" onClick={() => act(() => publish(qualityProfile(report, face)))}>
            Plot quality in Graph
          </button>
          <div role="group" aria-label="Original Curve stations">
            {choices.map(({parameter}) => <button key={parameter} onClick={() => act(() =>
              source(route.returnToSource(mesh, definition, face, parameter).fraction))}>
              Curve at t = {readout(parameter, 10)}
            </button>)}
          </div>
        </>}
      </> : <>
        <span role="status">The workspace changed. Original station links are suspended.</span>
        <button onClick={() => act(keep)}>Keep copy in Geometry</button>
      </>}
      <button onClick={exit}>{mesh ? "Exit Journey" : "Discard temporary edits"}</button>
      {mesh && report && <button aria-expanded={profiles} onClick={()=>showProfiles(!profiles)}>Linked station profiles</button>}
      {mesh && report && startGroup && <button onClick={()=>act(()=>startGroup(route.profileStations(report)))}>
        Create Project selection group
      </button>}
      {(problem || error) && <span role="alert">{problem || error}</span>}
    </nav>
    {profiles && rows.length > 0 && (() => {
      const current = choices.find(c => c.parameter === cursor) ?? choices[0];
      const index = rows.findIndex(row => row.parameter === current?.parameter);
      const pick = (index: number) => bus.publish(route.revision,bus.revisionNumber(),{kind:"sample",index});
      return <section aria-label="Linked sweep profiles" style={{maxHeight:"45vh",overflow:"auto",pointerEvents:"auto",background:"white"}}>
        <label>Curve station <input type="range" min={0} max={rows.length-1} value={Math.max(index,0)} onChange={e=>pick(e.target.valueAsNumber)}/></label>
        <output>t = {current?.parameter} · Mesh face {face} · Curve r{definition.identity.curveRevision}</output>
        <ProfilePlot label="Curve curvature by parameter" profile={{axis:"t",unit:"1/"+definition.units.position,x,series:[{label:"Curvature",color:"#16877c",values:curvature}]}} index={index} onPick={pick}/>
        <ProfilePlot label="Sweep angle by parameter" profile={{axis:"t",unit:"degrees",x,series:[{label:"First incident face minimum angle",color:"#386092",values:rows.map(r=>r.angle)}]}} index={index} onPick={pick}/>
      </section>;
    })()}
  </div>;
}
