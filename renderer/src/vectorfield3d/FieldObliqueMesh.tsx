import { useMemo } from "react";
import { DoubleSide, Vector3, type Plane } from "three";
import type { VectorField3DDocument, VectorField3DWorkspace } from "@math3d/core";
import { fieldPointToWorld } from "./fieldSeedPlacement3D";
import { fieldPlanePolygon } from "./fieldObliqueSlice";

type Point = [number, number, number];
export function FieldObliqueMesh({ axes, workspace, sample, onPick, clippingPlanes }: {
  axes: VectorField3DDocument["source"]["axes"]; workspace: VectorField3DWorkspace;
  sample: (p: Point) => readonly number[] | null; onPick?: (p: Point) => void;
  clippingPlanes?: Plane[];
}) {
  const geometryKey = JSON.stringify([axes, workspace.obliquePlane?.origin, workspace.obliquePlane?.normal, workspace.clipBounds]);
  const mesh = useMemo(() => {
    const polygon = fieldPlanePolygon(workspace.obliquePlane!, workspace.clipBounds);
    const positions: number[] = [], speeds: number[] = [];
    // Each face is flat-shaded by a physical sample at its centroid. Invalid triangles are holes.
    const add = (a: Vector3, b: Vector3, c: Vector3) => {
      const vector = sample(a.clone().add(b).add(c).divideScalar(3).toArray());
      if (!vector || !vector.every(Number.isFinite)) return;
      speeds.push(Math.hypot(...vector));
      for (const p of [a, b, c]) positions.push(...fieldPointToWorld(p.toArray(), axes));
    };
    for (let k = 1; k + 1 < polygon.length; k++) {
      const a = new Vector3(...polygon[0]!);
      const u = new Vector3(...polygon[k]!).sub(a), v = new Vector3(...polygon[k + 1]!).sub(a);
      const p = (i: number, j: number) => a.clone().addScaledVector(u, i / 12).addScaledVector(v, j / 12);
      for (let i = 0; i < 12; i++) for (let j = 0; i + j < 12; j++) {
        add(p(i, j), p(i + 1, j), p(i, j + 1));
        if (i + j < 11) add(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
      }
    }
    const max = Math.max(0, ...speeds);
    const colors = speeds.flatMap(speed => { const t = max ? speed / max : 0;
      const rgb = [.08 + .9 * t, .45 + .25 * t, .85 - .7 * t]; return [...rgb, ...rgb, ...rgb]; });
    return { positions: new Float32Array(positions), colors: new Float32Array(colors) };
  }, [geometryKey, sample]);
  return <mesh onClick={event => {
    if (!onPick || event.delta > 4 || clippingPlanes?.some(plane => plane.distanceToPoint(event.point) < 0)) return;
    event.stopPropagation();
    const span = Math.max(...axes.map(a => a.max - a.min));
    onPick(event.point.toArray().map((n, i) => Math.min(workspace.clipBounds[i]![1],
      Math.max(workspace.clipBounds[i]![0], n * span / 2 + (axes[i]!.min + axes[i]!.max) / 2))) as Point);
  }}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[mesh.positions, 3]} />
      <bufferAttribute attach="attributes-color" args={[mesh.colors, 3]} /></bufferGeometry>
    <meshBasicMaterial vertexColors side={DoubleSide} transparent opacity={.78} depthWrite={false}
      clippingPlanes={clippingPlanes} />
  </mesh>;
}
