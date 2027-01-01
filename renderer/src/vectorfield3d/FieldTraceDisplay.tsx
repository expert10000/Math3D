import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Matrix4, type InstancedMesh, type Plane } from "three";
import type { VectorField3DClipBounds, VectorField3DDocument, VectorField3DTrajectoryArtifact } from "@math3d/core";
import { fieldPointToWorld } from "./fieldSeedPlacement3D";
import { pointInsideFieldClip } from "./fieldProbe3D";
import { traceAtAge, traceResidence, traceSweep, trajectoryRotation } from "./fieldFlowGeometry";

type Props = { artifact: VectorField3DTrajectoryArtifact; document: VectorField3DDocument;
  clip: VectorField3DClipBounds; clippingPlanes: Plane[] };
export type FieldEmitter = Readonly<{ time: number; releaseInterval: number; count: number }>;
export const initialEmitter: FieldEmitter = { time: 0, releaseInterval: .1, count: 6 };

export function FieldEmitters({ artifact, document, clip, clippingPlanes, emitter }:
  Props & { emitter: RefObject<FieldEmitter> }) {
  const mesh = useRef<InstancedMesh>(null);
  const moves = useMemo(() => artifact.trajectories.filter(path => path.direction === "forward").slice(0, 8), [artifact]);
  const transform = useMemo(() => new Matrix4(), []);
  const previous = useRef<FieldEmitter | null>(null);
  useFrame(() => {
    if (!mesh.current || previous.current === emitter.current) return;
    const { time, releaseInterval, count } = emitter.current;
    let active = 0;
    for (const path of moves) for (let i = 0; i < count; i++) {
      const point = traceAtAge(path, time - i * releaseInterval);
      if (point && pointInsideFieldClip(point, clip))
        mesh.current.setMatrixAt(active++, transform.makeTranslation(...fieldPointToWorld(point, document.source.axes)));
    }
    mesh.current.count = active;
    mesh.current.instanceMatrix.needsUpdate = true;
    previous.current = emitter.current;
  });
  useEffect(() => { previous.current = null; }, [moves, clip, document.source.axes]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, 64]} frustumCulled={false}>
      <sphereGeometry args={[.023, 8, 6]} />
      <meshBasicMaterial clippingPlanes={clippingPlanes} color="#fdbd69" />
    </instancedMesh>;
}

export function FieldEmitterPlayback({ artifact, duration, emitter, clip, showResidence, toggleResidence }: {
  artifact: VectorField3DTrajectoryArtifact; duration: number; emitter: RefObject<FieldEmitter>;
  clip: VectorField3DClipBounds; showResidence: boolean; toggleResidence: (show: boolean) => void;
}) {
  const [stamp, setStamp] = useState(initialEmitter);
  const [playing, setPlaying] = useState(false);
  const move = (patch: Partial<FieldEmitter>) => {
    const next = { ...emitter.current, ...patch }; emitter.current = next; setStamp(next);
  };
  useEffect(() => {
    if (!playing) return;
    const start = emitter.current.time, begin = performance.now();
    const timer = window.setInterval(() => {
      const time = Math.min(duration, start + (performance.now() - begin) * duration / 6500);
      move({ time }); if (time >= duration) setPlaying(false);
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, duration]);
  const diagnostics = useMemo(() => artifact.trajectories.map(path =>
    ({ path, residence: traceResidence(path, clip), rotation: trajectoryRotation(path) })), [artifact, clip]);
  const unit = artifact.solver.parameterUnit;
  return <details><summary>Steady-flow emitters and residence time</summary>
    <label>Emitter timeline ({unit}) <input type="range" min={0} max={duration} step="any"
      value={Math.min(stamp.time, duration)} onChange={event => {
        setPlaying(false); move({ time: event.target.valueAsNumber });
      }} /></label>
    <label>Release spacing ({unit}) <input type="number" step="any" min={.000001}
      value={stamp.releaseInterval} onChange={event => {
        if (event.target.valueAsNumber > 0) move({ releaseInterval: event.target.valueAsNumber });
      }} /></label>
    <label>Particles per emitter <input type="number" min={1} max={8} step={1} value={stamp.count}
      onChange={event => {
        const count = event.target.valueAsNumber;
        if (Number.isInteger(count) && count >= 1 && count <= 8) move({ count });
      }} /></label>
    <button type="button" onClick={() => {
      if (stamp.time >= duration) move({ time: 0 });
      setPlaying(!playing);
    }}>{playing ? "Pause emitters" : "Play emitters"}</button>
    <label><input type="checkbox" checked={showResidence}
      onChange={event => toggleResidence(event.target.checked)} />Highlight residence segments</label>
    <p>Independent releases on steady solver paths. Gold highlights the in-box intervals used for the residence estimate.
      Turn and signed torsion describe the sampled path geometry.</p>
    <ul>{diagnostics.map(({ path, residence, rotation }) => <li key={`${path.direction}:${path.seedId}`}>
      {path.seedId} {path.direction}: residence {residence.toPrecision(6)} {unit} ·
      turn {rotation.turn.toPrecision(5)} rad · torsion {rotation.torsion.toPrecision(5)} rad</li>)}</ul>
  </details>;
}

export function FieldTraceSweep({ artifact, document, clip, clippingPlanes, style, radius }: Props &
  { style: "ribbons" | "tubes"; radius: number }) {
  const geometry = useMemo(() => traceSweep(artifact.trajectories, document.source.axes, clip,
    style, radius, artifact.solver.mode === "time-trajectory"), [artifact, document.source.axes, clip, style, radius]);
  return <mesh visible={geometry.indices.length > 0}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[geometry.vertices, 3]} />
      <bufferAttribute attach="index" args={[geometry.indices, 1]} />
    </bufferGeometry>
    <meshBasicMaterial side={DoubleSide} color={style === "tubes" ? "#69e2f5" : "#f2ae54"}
      clippingPlanes={clippingPlanes} />
  </mesh>;
}
