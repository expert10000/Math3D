import { Vector3 } from "three";
import type { FieldAdvancedDisplay, VectorField3DDocument } from "@math3d/core";

type Point = readonly [number, number, number];
export function physicalMeasurements(points: readonly Point[]) {
  const [a, b, c] = points.map(p => new Vector3(...p));
  if (!a || !b) return null;
  const displacement = b.clone().sub(a);
  const bc = c?.clone().sub(b);
  const angleDegrees = bc && bc.lengthSq() && displacement.lengthSq()
    ? displacement.clone().negate().angleTo(bc) * 180 / Math.PI : null;
  return { displacement: displacement.toArray(), length: displacement.length(), angleDegrees,
    triangleArea: bc ? displacement.clone().cross(bc).length() / 2 : null };
}

export function FieldMeasurementTools({ document, probe, points, change }: {
  document: VectorField3DDocument; probe: Point | null; points: FieldAdvancedDisplay["measurementPoints"];
  change: (points: FieldAdvancedDisplay["measurementPoints"]) => void;
}) {
  const unit = document.source.axes[0].unit;
  const compatible = document.source.axes.every(axis => axis.unit === unit);
  const measurement = compatible ? physicalMeasurements(points) : null;
  return <details className="fex-analysis"><summary>Physical measurements</summary>
    <p>Use a slice or 3D probe to place A, B and C. All coordinates use the source frame.</p>
    <button type="button" disabled={!compatible || !probe || points.length === 3}
      onClick={() => probe && change([...points, probe])}>Use current probe as {["A", "B", "C", "next point"][points.length]}</button>
    <button type="button" disabled={!points.length} onClick={() => change(points.slice(0, -1))}>Remove last point</button>
    {!compatible && <p>Distance requires matching Cartesian axis units.</p>}
    {points.length > 0 && <ol>{points.map((point, index) => <li key={index}>
      {["A", "B", "C"][index]} ({point.join(", ")}) {unit}</li>)}</ol>}
    {measurement && <output>AB displacement ({measurement.displacement.map(n => n.toPrecision(6)).join(", ")}) {unit}
      {" · "}AB length {measurement.length.toPrecision(6)} {unit}
      {measurement.angleDegrees !== null && ` · ∠ABC ${measurement.angleDegrees.toPrecision(6)}°`}
      {measurement.triangleArea !== null && ` · triangle area ${measurement.triangleArea.toPrecision(6)} ${unit}²`}
    </output>}
  </details>;
}
