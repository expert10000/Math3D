import { useState } from "react";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { prepareSweepJourney } from "../journeys/nativeSweep";
import { sweepJourney } from "../journeys/nativeSweep";
import WorkerFactory from "../workers/meshInspectionWorker.ts?worker&inline";
import type { MeshStudyResult } from "./meshStudyModel";
import { qualityProfile, type LinkedProfile } from "./studyProfile";
import { useStudyJob } from "./useStudyJob";
import { readout } from "./ProfilePlot";

type Props = {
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
export function SweepJourneyBar({route, mesh, definition, face, select, source, publish, keep, exit}: Props) {
  const job = useStudyJob<MeshStudyResult>(WorkerFactory, mesh ? route.request : null);
  const [error, setError] = useState("");
  const act = (action: () => void) => {
    try { setError(""); action(); }
    catch (e) { setError((e as Error).message); }
  };
  const report = job.result?.stage === "quality" ? job.result : null;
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
      {(problem || error) && <span role="alert">{problem || error}</span>}
    </nav>
  </div>;
}
