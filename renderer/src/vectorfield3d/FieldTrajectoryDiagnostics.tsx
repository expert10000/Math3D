import { useState } from "react";
import { vectorField3DSliceCoordinates, type VectorField3DDocument, type VectorField3DEquilibriumSearch,
  type VectorField3DTrajectoryArtifact } from "@math3d/core";
import { saddleConnectionCandidates, trajectoryKnot } from "./fieldTrajectoryMetrics";

export function FieldTrajectoryDiagnostics({ document, result, equilibria, onProbe }: {
  document: VectorField3DDocument; result: VectorField3DTrajectoryArtifact;
  equilibria: VectorField3DEquilibriumSearch | null;
  onProbe: (point: readonly [number, number, number]) => void;
}) {
  const [seed, setSeed] = useState("");
  const [index, setIndex] = useState(0);
  const [radius, setRadius] = useState("");
  const path = result.trajectories.find(p => p.seedId === seed) ?? result.trajectories[0];
  if (!path || result.source.structuralHash !== document.identity.structuralHash) return null;
  const axisUnit = document.source.axes[0].unit;
  const comparableAxes = document.source.axes.every(axis => axis.unit === axisUnit);
  const current = Math.min(index, Math.max(0, path.points.length - 1));
  const timeMode = result.solver.mode === "time-trajectory";
  const knot = trajectoryKnot(path, current, timeMode);
  const exact = knot && (document.source.field.kind !== "scientific-bundle" ||
    knot.position.every((value, axis) => vectorField3DSliceCoordinates(document, axis as 0 | 1 | 2)
      .some(sample => sample === value)));
  const candidates = equilibria && comparableAxes
    ? saddleConnectionCandidates(result, equilibria, Number(radius)) : [];
  const pointLabel = (position: readonly number[]) => position.map(value => value.toPrecision(6)).join(", ");
  return <details className="fex-analysis"><summary>Trajectory and topology laboratory</summary>
    <label>Inspect seed <select value={path.seedId} onChange={event => {
      setSeed(event.target.value); setIndex(0);
    }}>{result.trajectories.map(item => <option key={item.seedId} value={item.seedId}>{item.seedId}</option>)}</select></label>
    {knot && <><label>Accepted path knot <input type="range" min={0} max={path.points.length - 1}
      value={current} onChange={event => setIndex(event.target.valueAsNumber)} /></label>
      <p>Knot {current + 1}/{path.points.length} · ({pointLabel(knot.position)}) ·
        {" "}{knot.time.toPrecision(5)} {result.solver.parameterUnit} · arc {knot.arcLength.toPrecision(5)} {axisUnit}.
        {comparableAxes && knot.segmentMeanSpeed !== null &&
          ` Segment mean speed ${knot.segmentMeanSpeed.toPrecision(5)} ${axisUnit}/${result.solver.parameterUnit}.`}
        {" "}Maximum estimated local error {path.maxEstimatedLocalError.toPrecision(3)} {axisUnit}.</p>
      <button type="button" disabled={!exact} onClick={() => onProbe(knot.position)}>Probe selected knot</button>
      {!exact && <p>This path knot is between native lattice samples.</p>}
    </>}
    {equilibria && comparableAxes && <fieldset><legend>Saddle connection screening</legend>
      <label>Endpoint distance ({axisUnit}) <input type="number" step="any" min={0} value={radius}
        onChange={event => setRadius(event.target.value)} /></label>
      {Number(radius) > 0 && <p>{candidates.length} candidate connection(s) from this run.</p>}
      {candidates.map(candidate => <p key={candidate.seedId}>{candidate.seedId} · ({pointLabel(candidate.from.position)})
        {" "}→ ({pointLabel(candidate.to.position)}) · endpoint distances {candidate.from.distance.toPrecision(3)}
        {" "}and {candidate.to.distance.toPrecision(3)} {axisUnit}.</p>)}
      <p>Endpoint proximity screens distinct classified saddles. Verifying an invariant connection requires separate analysis.</p>
    </fieldset>}
  </details>;
}
