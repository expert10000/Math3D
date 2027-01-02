import { useEffect, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import type { CurveDocument, VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";
import { fieldPointToWorld } from "./fieldSeedPlacement3D";
import { pointInsideFieldClip } from "./fieldProbe3D";
import { pathPoint, temporalPathResidence } from "./fieldTimelineModel";

type Point = readonly [number, number, number];
export type FieldParticle = RefObject<Point | null>;

export function FieldParticleMarker({ particle, axes, clip }: { particle: FieldParticle;
  axes: VectorField3DDocument["source"]["axes"]; clip: VectorField3DClipBounds }) {
  const mesh = useRef<Mesh>(null);
  useFrame(() => { if (!mesh.current) return;
    const point = particle.current;
    mesh.current.visible = !!point && pointInsideFieldClip(point, clip);
    if (point && mesh.current.visible) mesh.current.position.set(...fieldPointToWorld(point, axes));
  });
  return <mesh ref={mesh} visible={false}><sphereGeometry args={[.044, 12, 8]} />
    <meshBasicMaterial color="#ff669c" depthTest={false} /></mesh>;
}

export function FieldParticlePlayback({ curve, unit, particle, cursor, onCursor, clip }: {
  curve: CurveDocument; unit: string; particle: FieldParticle;
  cursor?: number; onCursor?: (time: number) => void; clip?: VectorField3DClipBounds;
}) {
  const { min, max } = curve.source.domain;
  const [time, setTime] = useState(min);
  const [playing, setPlaying] = useState(false);
  const timeRef = useRef(min);
  const move = (t: number) => { timeRef.current = t; setTime(t); };
  useEffect(() => {
    if (cursor !== undefined && cursor >= min && cursor <= max) { setPlaying(false); move(cursor); }
  }, [cursor, min, max]);
  useEffect(() => { particle.current = pathPoint(curve, time);
    return () => { particle.current = null; }; }, [curve, time, particle]);
  useEffect(() => {
    if (!playing) return;
    const from = timeRef.current, started = performance.now();
    const timer = window.setInterval(() => {
      const t = Math.min(max, from + (performance.now() - started) * (max - min) / 6000);
      move(t); if (t >= max) setPlaying(false);
    }, 40);
    return () => window.clearInterval(timer);
  }, [playing, min, max]);
  return <fieldset><legend>Particle on saved time-dependent path</legend>
    <label>Path time <input type="range" min={min} max={max} step="any" value={time}
      onChange={event => { setPlaying(false); move(Number(event.target.value)); }} /></label>
    <output>{time.toPrecision(6)} {unit} · ({pathPoint(curve, time)?.map(n => n.toPrecision(6)).join(", ")})</output>
    <button type="button" onClick={() => { if (time >= max) move(min); setPlaying(!playing); }}>
      {playing ? "Pause particle" : "Play particle"}</button>
    {onCursor && <button type="button" onClick={() => { setPlaying(false); onCursor(time); }}>Pin playback time</button>}
    {clip && <p>Residence in clip through current time {temporalPathResidence(curve, clip, time)?.toPrecision(5) ?? "unavailable"} {unit}.
      Linear segments between saved solver knots.</p>}
    <p>Pink marker in the 3D view · six-second replay of the saved trajectory. Arrows show the active frame.</p>
  </fieldset>;
}
