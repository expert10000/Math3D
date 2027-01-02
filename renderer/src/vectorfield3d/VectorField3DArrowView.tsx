import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { DoubleSide, OrthographicCamera, Raycaster, Vector2 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { VectorField3DArrowArtifact, VectorField3DDocument,
  VectorField3DTrajectoryArtifact, VectorField3DCameraPreset,
  VectorField3DClipBounds, VectorField3DCameraState, VectorField3DIsosurface } from "@math3d/core";
import { selectVectorField3DPreview, type VectorField3DPreviewDetail } from
  "./vectorField3DProgressivePreview";
import { fieldPointToWorld, intersectFieldSeedPlane, seedPlaneNormalAxis,
  type SeedPlane3D } from "./fieldSeedPlacement3D";
import { projectLocalSeparatrixStatus, vectorField3DIsosurfaceSampler, verifiedVectorFieldSampler,
  type Math3DProject } from "@math3d/core";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import { FieldParticleMarker, type FieldParticle } from "./FieldParticlePlayback";
import { FieldObliqueMesh } from "./FieldObliqueMesh";
import { seedGroupStyle } from "./seedGroupManagement";
import { trajectoryGroupGeometry } from "./trajectoryGroupGeometry";
import { fieldProbe3D, fieldProbeDistance, pointInsideFieldClip } from "./fieldProbe3D";
import { clippedPlaneOutline, residenceGeometry, worldFieldPlane } from "./fieldFlowGeometry";
import { FieldEmitters, FieldEmitterPlayback, FieldTraceSweep, initialEmitter } from "./FieldTraceDisplay";
import type { FieldPointOverlay } from "./FieldFtleMap";
import { FieldSceneCaptureSlot, FieldScenePoints, FieldSceneTraces, type FieldSceneCapture } from "./FieldSceneEvidence";
import { exportFieldFigure } from "./fieldFigureExport";
import { defaultFieldStudio } from "@math3d/core";
import { glyphColor } from "./FieldGpuReadout";

function SeedPlanePointer({ plane, fixedCoordinate, axes, onPropose }: {
  plane: SeedPlane3D; fixedCoordinate: number;
  axes: VectorField3DDocument["source"]["axes"];
  onPropose: (point: readonly [number, number, number] | null, reason: string | null) => void;
}) {
  const { gl, camera } = useThree();
  const publish = useRef(onPropose);
  useEffect(() => { publish.current = onPropose; }, [onPropose]);
  useEffect(() => {
    const canvas = gl.domElement;
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = "crosshair";
    let down: readonly [number, number] | null = null;
    const onDown = (event: PointerEvent) => {
      down = event.button === 0 ? [event.clientX, event.clientY] : null;
    };
    const onUp = (event: PointerEvent) => {
      if (!down || event.button !== 0 ||
          Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 4) {
        down = null; return;
      }
      down = null;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const pointer = new Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1,
        1 - (event.clientY - bounds.top) / bounds.height * 2);
      const raycaster = new Raycaster();
      raycaster.setFromCamera(pointer, camera);
      const hit = intersectFieldSeedPlane({ origin: raycaster.ray.origin.toArray(),
        direction: raycaster.ray.direction.toArray() }, plane, fixedCoordinate, axes);
      publish.current(hit.point, hit.reason);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    return () => {
      canvas.style.cursor = previousCursor;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
    };
  }, [axes, camera, fixedCoordinate, gl, plane]);
  return null;
}

const cameraPositions: Record<VectorField3DCameraPreset, readonly [number, number, number]> = {
  perspective: [2.7, 2.2, 2.7], xy: [0, 0, 4], xz: [0, 4, 0], yz: [4, 0, 0],
};
function CameraPreset({ preset, controls, onReady, savedState }: { preset: VectorField3DCameraPreset;
  savedState: VectorField3DCameraState | null;
  controls: React.RefObject<OrbitControlsImpl | null>;
  onReady: (preset: VectorField3DCameraPreset) => void }) {
  const { camera, invalidate } = useThree();
  const [px, py, pz] = savedState?.position ?? cameraPositions[preset];
  const [tx, ty, tz] = savedState?.target ?? [0, 0, 0];
  const zoom = savedState?.zoom ?? (preset === "perspective" ? 1 : 140);
  useEffect(() => {
    camera.position.set(px, py, pz);
    if (camera instanceof OrthographicCamera) camera.zoom = zoom;
    const up: readonly [number, number, number] = preset === "xz" || preset === "yz" ?
      [0, 0, 1] : [0, 1, 0];
    camera.up.set(...up);
    camera.lookAt(tx, ty, tz);
    camera.updateProjectionMatrix();
    controls.current?.target.set(tx, ty, tz);
    controls.current?.update();
    invalidate();
  }, [camera, controls, invalidate, preset, px, py, pz, tx, ty, tz, zoom]);
  useEffect(() => onReady(preset), [onReady, preset]);
  return null;
}
export { pointInsideFieldClip } from "./fieldProbe3D";

export function VectorField3DArrowView({ document, project, particle, artifact, trajectories, isosurface, surfaces, probe,
  scientificPoints, vortexTraces,
  onCameraStateChange, seedPlane, onSeedPlaneChange, onSeedFixedCoordinateChange,
  onSeedPropose, proposedSeed, seedPlacementDisabled, onProbeSelect, probeDisabled }: {
  document: VectorField3DDocument; project?: Math3DProject | null; particle?: FieldParticle; artifact: VectorField3DArrowArtifact;
  trajectories?: VectorField3DTrajectoryArtifact | null;
  isosurface?: VectorField3DIsosurface | null;
  surfaces?: readonly VectorField3DIsosurface[];
  scientificPoints?: readonly FieldPointOverlay[];
  vortexTraces?: readonly (readonly FieldPointOverlay["position"][])[];
  probe?: readonly [number, number, number] | null;
  onCameraStateChange?: (state: VectorField3DCameraState) => void;
  seedPlane?: SeedPlane3D | null;
  onSeedPlaneChange?: (plane: SeedPlane3D | null) => void;
  onSeedFixedCoordinateChange?: (axis: 0 | 1 | 2, coordinate: number) => void;
  onSeedPropose?: (point: readonly [number, number, number] | null,
    reason: string | null) => void;
  proposedSeed?: readonly [number, number, number] | null;
  seedPlacementDisabled?: boolean;
  onProbeSelect?: (point: readonly [number, number, number], sectionHit?: readonly [number, number, number]) => void;
  probeDisabled?: boolean;
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  const figureCapture = useRef<FieldSceneCapture | null>(null);
  const [figureStatus, setFigureStatus] = useState("");
  const [showSeparatrices, setShowSeparatrices] = useState(false);
  const workspace = document.workspace;
  const presentation = workspace?.studio?.presentation ?? defaultFieldStudio.presentation;
  const advanced = workspace?.advancedDisplay;
  const emitter = useRef(initialEmitter);
  const [showResidence, toggleResidence] = useState(false);
  const clip = workspace?.clipBounds ?? document.source.axes.map(axis =>
    [axis.min, axis.max]) as unknown as VectorField3DClipBounds;
  const axes = document.source.axes;
  const branches = useMemo(() => {
    if (!project || !showSeparatrices) return [];
    return project.workspace.entries.flatMap(entry => {
      const curve = entry.checkpoint;
      if (curve.format !== "math3d.curve-document" ||
          curve.source.definition.sourceIds?.[0] !== document.identity.id ||
          curve.source.definition.settings?.sourceRevision !== document.identity.revision ||
          curve.source.definition.settings?.sourceStructuralHash !== document.identity.structuralHash ||
          projectLocalSeparatrixStatus(project, curve).status !== "current") return [];
      const points = curve.source.definition.points as readonly (readonly [number, number, number])[] | undefined;
      return points ? [{ id: curve.identity.id, positions: new Float32Array(points.slice(1).flatMap((point, i) =>
        [...fieldPointToWorld(points[i]!, axes), ...fieldPointToWorld(point, axes)])),
        stable: curve.source.definition.settings?.branch === "stable" }] : [];
    });
  }, [project, document.identity, axes, showSeparatrices]);
  const clippingPlanes = useMemo(() => (advanced?.planes ?? []).map(plane => worldFieldPlane(plane, axes)),
    [advanced?.planes, axes]);
  const outline = useMemo(() => clippedPlaneOutline(advanced?.planes ?? [], clip, axes),
    [advanced?.planes, clip, axes]);
  const timed = trajectories?.solver.mode === "time-trajectory";
  const playbackDuration = timed ? Math.max(0, ...trajectories.trajectories.map(path => Math.abs(path.points.at(-1)?.time ?? 0))) : 0;
  const residence = useMemo(() => showResidence && trajectories ?
    residenceGeometry(trajectories.trajectories, clip, axes) : null, [showResidence, trajectories, clip, axes]);
  const preset = workspace?.cameraPreset ?? "perspective";
  const [probePlane, setProbePlane] = useState<SeedPlane3D | null>(null);
  const planeEnabled = !!workspace?.obliquePlane;
  const sourceKey = JSON.stringify([document.identity, project?.identity]);
  type Sampler = ReturnType<typeof vectorField3DIsosurfaceSampler>;
  const [section, setSection] = useState<{ key: string; sample?: Sampler; error?: string }>();
  useEffect(() => {
    if (!planeEnabled) return;
    let epoch = 0;
    const load = async () => {
      const current = ++epoch;
      setSection(undefined);
      try {
        const sample = document.source.field.kind === "expressions" ? vectorField3DIsosurfaceSampler(document)
          : verifiedVectorFieldSampler(document, await loadVerifiedVectorFieldTransfer(document, undefined,
            project ? { project } : undefined)).sample;
        if (epoch === current) setSection({ key: sourceKey, sample });
      } catch (error) { if (epoch === current) setSection({ key: sourceKey, error: String(error) }); }
    };
    void load();
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, load);
    window.addEventListener("focus", load);
    return () => { epoch++; window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, load);
      window.removeEventListener("focus", load); };
  }, [sourceKey, planeEnabled]);
  const [probePickStatus, setProbePickStatus] = useState("");
  const [distanceOrigin, setDistanceOrigin] = useState<{ generation: string;
    point: readonly [number, number, number] }>();
  const pickPlane = seedPlane ?? probePlane;
  const probeActive = !seedPlane && !!probePlane && !!onProbeSelect && !probeDisabled;
  const pickProbe = (hit: readonly [number, number, number] | null, oblique = false) => {
    try {
      if (!hit) throw new RangeError("The camera ray missed the selected probe plane.");
      const point = fieldProbe3D(document, hit, clip);
      onProbeSelect?.(point, oblique ? hit : undefined);
      setProbePickStatus(document.source.field.kind === "expressions" ? "" :
        "Probe snapped to the nearest verified lattice coordinates inside the clip.");
    } catch (error) {
      setProbePickStatus(error instanceof Error ? error.message : String(error));
    }
  };
  const measurement = probe && distanceOrigin?.generation === document.identity.structuralHash ?
    fieldProbeDistance(distanceOrigin.point, probe, document.source.axes) : null;
  const [cameraStatus, setCameraStatus] = useState("Camera ready. Use arrow keys to orbit, + or − to zoom, Home to reset.");
  const [previewState, setPreviewState] = useState<{
    artifact: VectorField3DArrowArtifact; detail: VectorField3DPreviewDetail
  }>({ artifact, detail: "overview" });
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detail = previewState.artifact === artifact ? previewState.detail : "overview";
  const preview = useMemo(() => selectVectorField3DPreview(artifact, document.source.axes, detail),
    [artifact, document.source.axes, detail]);
  const stopPreviewTimer = useCallback(() => {
    if (previewTimer.current !== null) clearTimeout(previewTimer.current);
    previewTimer.current = null;
  }, []);
  const refinePreview = useCallback(() => {
    stopPreviewTimer();
    previewTimer.current = setTimeout(() => {
      setPreviewState({ artifact, detail: "full" });
      previewTimer.current = null;
    }, 240);
  }, [artifact, stopPreviewTimer]);
  useEffect(() => {
    setPreviewState({ artifact, detail: "overview" });
    refinePreview();
    return stopPreviewTimer;
  }, [artifact, preset, refinePreview, stopPreviewTimer]);
  const beginCameraMove = () => {
    stopPreviewTimer();
    setPreviewState({ artifact, detail: "overview" });
  };
  const onCameraReady = useCallback((next: VectorField3DCameraPreset) =>
    setCameraStatus(`Camera ready. Use arrow keys to orbit, + or − to zoom, Home to reset. Preset ${next}.`), []);
  const reportCamera = () => {
    const current = controls.current;
    if (!current) return;
    setCameraStatus(`Camera azimuth ${Math.round(current.getAzimuthalAngle() * 180 / Math.PI)}°, ` +
      `polar ${Math.round(current.getPolarAngle() * 180 / Math.PI)}°, ` +
      `distance ${current.getDistance().toFixed(2)}.`);
    onCameraStateChange?.({ position: [current.object.position.x, current.object.position.y,
      current.object.position.z], target: [current.target.x, current.target.y, current.target.z],
      zoom: current.object.zoom });
  };
  const moveCamera = (action: "left" | "right" | "up" | "down" | "in" | "out" | "reset") => {
    const current = controls.current;
    if (!current) return;
    beginCameraMove();
    const angle = Math.PI / 12;
    if (action === "left" || action === "right") current.setAzimuthalAngle(current.getAzimuthalAngle() +
      (action === "left" ? -angle : angle));
    else if (action === "up" || action === "down") current.setPolarAngle(Math.max(.1, Math.min(Math.PI - .1,
      current.getPolarAngle() + (action === "up" ? -angle : angle))));
    else if (action === "in") current.dollyIn(1.25);
    else if (action === "out") current.dollyOut(1.25);
    else {
      current.object.position.set(...cameraPositions[preset]);
      if (current.object instanceof OrthographicCamera) {
        current.object.zoom = 140;
        current.object.updateProjectionMatrix();
      }
      const up: readonly [number, number, number] = preset === "xz" || preset === "yz" ?
        [0, 0, 1] : [0, 1, 0];
      current.object.up.set(...up);
      current.target.set(0, 0, 0);
      current.object.lookAt(0, 0, 0);
    }
    current.update(); reportCamera(); refinePreview();
  };
  const onCameraKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const action = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
      "+": "in", "=": "in", "-": "out", Home: "reset" } as const)[event.key as
        "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "+" | "=" | "-" | "Home"];
    if (action) { event.preventDefault(); moveCamera(action); }
  };
  const geometry = useMemo(() => {
    const axes = document.source.axes;
    const span = Math.max(...axes.map(axis => axis.max - axis.min));
    const maxMagnitude = Math.max(...artifact.arrows.map(arrow => arrow.magnitude), 1e-12);
    const positions: number[] = [], colors: number[] = [], stationary: number[] = [];
    const add = (a: number[], b: number[], color: number[]) => {
      positions.push(...a, ...b); colors.push(...color, ...color);
    };
    for (const arrow of preview.arrows) {
      if (!pointInsideFieldClip(arrow.position, clip)) continue;
      const start = arrow.position.map((value, axis) =>
        (value - (axes[axis]!.min + axes[axis]!.max) / 2) * 2 / span);
      if (arrow.kind !== "arrow") { stationary.push(...start); continue; }
      const direction = arrow.vector.map(value => value / arrow.magnitude);
      const spacing = Math.min(...axes.map((axis, index) =>
        (axis.max - axis.min) * 2 / span / Math.max(artifact.density[index] - 1, 1)));
      const length = Math.min(spacing * .74, spacing * .18 + spacing * .56 *
        Math.min(1, arrow.magnitude * artifact.magnitudeScale / maxMagnitude));
      const end = start.map((value, axis) => value + direction[axis]! * length);
      const selected = artifact.colorBy === "speed" ? arrow.magnitude :
        arrow.vector[{ p: 0, q: 1, r: 2 }[artifact.colorBy]];
      const t = artifact.colorBy === "speed" ? selected / maxMagnitude :
        (selected / maxMagnitude + 1) / 2;
      const color = glyphColor(t, presentation.palette);
      add(start, end, color);
      const basis = Math.abs(direction[2]!) < .8 ? [0, 0, 1] : [0, 1, 0];
      const side = [direction[1]! * basis[2]! - direction[2]! * basis[1]!,
        direction[2]! * basis[0]! - direction[0]! * basis[2]!,
        direction[0]! * basis[1]! - direction[1]! * basis[0]!];
      const sideLength = Math.hypot(...side);
      for (const sign of [-1, 1]) add(end, end.map((value, axis) => value -
        direction[axis]! * length * .22 + sign * side[axis]! / sideLength * length * .13), color);
    }
    return { positions: new Float32Array(positions), colors: new Float32Array(colors),
      stationary: new Float32Array(stationary) };
  }, [document.source.axes, artifact, clip, preview, presentation.palette]);
  const paths = useMemo(() => trajectoryGroupGeometry(document, trajectories, clip),
    [document, trajectories, clip]);
  const surfacePositions = useMemo(() => [...(isosurface ? [isosurface] : []), ...(surfaces ?? [])].map(surface => {
    const axes = document.source.axes;
    const span = Math.max(...axes.map(axis => axis.max - axis.min));
    const positions = new Float32Array(surface.positions.length);
    for (let index = 0; index < positions.length; index++) {
      const axis = index % 3;
      positions[index] = (surface.positions[index]! -
        (axes[axis]!.min + axes[axis]!.max) / 2) * 2 / span;
    }
    return { surface, positions };
  }), [document.source.axes, isosurface, surfaces]);
  const domainBox = useMemo(() => {
    const axes = document.source.axes, span = Math.max(...axes.map(axis => axis.max - axis.min));
    const half = axes.map(axis => (axis.max - axis.min) / span);
    const corners = Array.from({ length: 8 }, (_, index) => [
      (index & 1 ? 1 : -1) * half[0]!, (index & 2 ? 1 : -1) * half[1]!,
      (index & 4 ? 1 : -1) * half[2]!] as const);
    const positions: number[] = [];
    for (let index = 0; index < 8; index++) for (const bit of [1, 2, 4])
      if (!(index & bit)) positions.push(...corners[index]!, ...corners[index | bit]!);
    return new Float32Array(positions);
  }, [document.source.axes]);
  const clipBox = useMemo(() => {
    const axes = document.source.axes, span = Math.max(...axes.map(axis => axis.max - axis.min));
    const ends = clip.map((bounds, axis) => bounds.map(value =>
      (value - (axes[axis]!.min + axes[axis]!.max) / 2) * 2 / span));
    const corners = Array.from({ length: 8 }, (_, index) => [
      ends[0]![index & 1 ? 1 : 0]!, ends[1]![index & 2 ? 1 : 0]!,
      ends[2]![index & 4 ? 1 : 0]!] as const);
    const positions: number[] = [];
    for (let index = 0; index < 8; index++) for (const bit of [1, 2, 4])
      if (!(index & bit)) positions.push(...corners[index]!, ...corners[index | bit]!);
    return new Float32Array(positions);
  }, [clip, document.source.axes]);
  const visibleCount = preview.arrows.filter(arrow => pointInsideFieldClip(arrow.position, clip)).length;
  const maximum = Math.max(...artifact.arrows.map(arrow => arrow.magnitude), 0);
  const probePosition = probe?.map((value, axis) => (value -
    (document.source.axes[axis]!.min + document.source.axes[axis]!.max) / 2) * 2 /
    Math.max(...document.source.axes.map(item => item.max - item.min))) as
    [number, number, number] | undefined;
  const seedNormal = pickPlane ? seedPlaneNormalAxis(pickPlane) : null;
  const seedFixed = seedNormal === null ? null : workspace?.sliceCoordinates[seedNormal] ??
    (document.source.axes[seedNormal]!.min + document.source.axes[seedNormal]!.max) / 2;
  const seedPlanePosition = seedNormal === null || seedFixed === null ? null :
    fieldPointToWorld(document.source.axes.map((axis, index) =>
      index === seedNormal ? seedFixed : (axis.min + axis.max) / 2), document.source.axes);
  const seedPlaneSpan = Math.max(...document.source.axes.map(axis => axis.max - axis.min));
  const seedPlaneSize = seedPlane === "xy" ? [0, 1] : seedPlane === "xz" ? [0, 2] : [2, 1];
  const seedMarkerPosition = proposedSeed ? fieldPointToWorld(proposedSeed, document.source.axes) : null;
  const trajectoryGroups = [...new Set(trajectories?.trajectories.map(path =>
    document.source.seeds.find(seed => seed.id === path.seedId)?.group ?? "manual") ?? [])];
  const colorLabel = artifact.colorBy === "speed" ? `magnitude 0–${maximum.toPrecision(4)}` :
    `${artifact.colorBy.toUpperCase()} component −${maximum.toPrecision(4)}–${maximum.toPrecision(4)}`;
  const fullSampleShape = document.source.field.kind === "scientific-bundle" ?
    document.source.field.references[0].shape.map(size => Math.min(size, 32)) : null;
  const completeTransfer = artifact.verifiedSamples?.sampleShape.every((size, axis) =>
    size === fullSampleShape?.[axis]) ?? false;
  return <figure aria-label="3D vector arrow renderer" className="graph2d-scientific-volume">
    <figcaption>{artifact.accepted} of {artifact.evaluated} bounded samples · {artifact.stationary} stationary ·
      {" "}{artifact.rejected} rejected · density {artifact.density.join(" × ")}</figcaption>
    <p role="status" aria-live="polite" data-testid="vector-field3d-preview-status">
      {preview.detail === "overview" ? "Overview" : "Full detail"}: {preview.count} of
      {" "}{artifact.accepted} evaluated positions selected for display. Camera movement changes display detail only.
    </p>
    {artifact.verifiedSamples && <p role="status" aria-live="polite"
      data-testid="vector-field3d-transfer-status">
      {completeTransfer ? "Full" : "Initial"} verified transfer lattice:
      {" "}{artifact.verifiedSamples.sampleShape.join(" × ")} samples per component.
    </p>}
    <details aria-label="3D preview provenance"><summary>Preview sample provenance</summary>
      <p>Document {artifact.source.documentId} · revision {artifact.source.revision} ·
        source structure <code>{artifact.source.structuralHash}</code>.</p>
      {artifact.verifiedSamples && <><p>Verified dataset source <code>{artifact.verifiedSamples.sourceHash}</code> ·
        glyph view <code>{artifact.verifiedSamples.viewHash}</code> · transfer lattice
        {" "}{artifact.verifiedSamples.sampleShape.join(" × ")}.</p>
        <ul>{artifact.verifiedSamples.components.map(component => <li key={component.name}>
          {component.name} transfer sample: <code>{component.sampleSha256}</code>
          {component.verifiedChunks && ` · ${component.verifiedChunks.loaded} of ${component.verifiedChunks.total} source chunks verified`}
          {component.verifiedTiles && ` · ${component.verifiedTiles.loaded} of ${component.verifiedTiles.total} source tiles verified`}
          {component.verifiedOverview && ` · bounded overview verified ${component.verifiedOverview}`}
        </li>)}</ul></>}
      <p>Displayed sample selection <code>{preview.selectionHash}</code>.</p>
    </details>
    {onSeedPlaneChange && <div role="group" aria-label="3D seed placement"
      className="vector-field3d-camera-controls">
      <label>Seed plane <select aria-label="3D seed plane" value={seedPlane ?? ""}
        disabled={seedPlacementDisabled}
        onChange={event => {
          setProbePlane(null);
          onSeedPlaneChange(event.target.value as SeedPlane3D || null);
        }}>
        <option value="">Off</option><option value="xy">XY</option>
        <option value="xz">XZ</option><option value="yz">YZ</option>
      </select></label>
      {seedPlane && seedNormal !== null && seedFixed !== null && <label>
        {document.source.axes[seedNormal]!.label} plane coordinate
        <input type="number" aria-label="3D seed plane coordinate" value={seedFixed}
          min={document.source.axes[seedNormal]!.min} max={document.source.axes[seedNormal]!.max}
          step="any" disabled={seedPlacementDisabled}
          onChange={event => {
            const value = Number(event.target.value);
            if (Number.isFinite(value)) onSeedFixedCoordinateChange?.(seedNormal, value);
          }} /> {document.source.axes[seedNormal]!.unit}</label>}
      {seedPlane && <span>Click the 3D view to propose a seed on the selected plane; drag to orbit.</span>}
    </div>}
    {onProbeSelect && <div role="group" aria-label="3D probe measurements" className="vector-field3d-camera-controls">
      <label>Probe plane <select aria-label="3D probe plane" value={probePlane ?? ""} disabled={probeDisabled}
        onChange={event => {
          onSeedPlaneChange?.(null);
          setProbePlane(event.target.value as SeedPlane3D || null);
          setProbePickStatus("");
        }}>
        <option value="">Off</option><option value="xy">XY</option>
        <option value="xz">XZ</option><option value="yz">YZ</option>
      </select></label>
      {probeActive && seedFixed !== null && <span>Pick on the current {probePlane?.toUpperCase()} slice at {
        seedFixed} {document.source.axes[seedNormal!]!.unit}, or enter a probe in the Inspector.</span>}
      {probe && <button type="button" onClick={() =>
        setDistanceOrigin({ generation: document.identity.structuralHash, point: probe })}>Measure from current probe</button>}
      {measurement && <output aria-label="3D probe displacement">
        {measurement.delta.map((value, axis) => `Δ${document.source.axes[axis]!.label} ${value} ${document.source.axes[axis]!.unit}`).join(" · ")}
        {measurement.distance === null ? " · Axis units differ" : ` · Distance ${measurement.distance} ${measurement.unit}`}
      </output>}
      {probePickStatus && <span role="status">{probePickStatus}</span>}
    </div>}
    {workspace?.obliquePlane?.hit && section?.key === sourceKey && section.sample &&
      <output aria-label="Oblique physical probe">Section hit ({workspace.obliquePlane.hit.join(", ")})
        {" "}{document.source.axes[0].unit} · vector ({section.sample([...workspace.obliquePlane.hit])?.join(", ") ?? "undefined"})
        {" "}{document.source.field.kind === "scientific-bundle" ? document.source.field.componentUnits.join(", ") :
          document.source.field.components.map(c => c.unit).join(", ")}</output>}
    {planeEnabled && <p role="status">{section?.key === sourceKey && section.error ? section.error :
      "Oblique slice · speed from blue (zero) to amber (section maximum). " +
      (document.source.field.kind === "expressions" ? "Analytic samples." :
        "Verified trilinear samples. Linked picks snap to the native lattice.")}</p>}
    <div role="group" aria-label="3D camera viewport" tabIndex={0} onKeyDown={onCameraKey}
      style={{ width: "100%", height: "clamp(260px, 45vh, 640px)", background: "#0d1726" }}>
      <Canvas key={preset === "perspective" ? "perspective" : "orthographic"}
        onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
        orthographic={preset !== "perspective"}
        camera={preset === "perspective" ? { position: cameraPositions[preset], fov: 48 } :
          { position: cameraPositions[preset], zoom: 140 }}>
        <FieldSceneCaptureSlot capture={figureCapture} />
        {scientificPoints && <FieldScenePoints axes={axes} points={scientificPoints} />}
        {vortexTraces && <FieldSceneTraces axes={axes} traces={vortexTraces} clippingPlanes={clippingPlanes} />}
        {advanced && <FieldScenePoints axes={axes} points={advanced.measurementPoints.map(position =>
          ({ position, color: "#fcfcf8" }))} />}
        {branches.map(branch => <lineSegments key={branch.id}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[branch.positions, 3]} /></bufferGeometry>
          <lineBasicMaterial clippingPlanes={clippingPlanes} color={branch.stable ? "#6fe6f3" : "#f2ae54"} />
        </lineSegments>)}
        <CameraPreset preset={preset} controls={controls} onReady={onCameraReady}
          savedState={workspace?.cameraState ?? null} />
        {seedPlane && seedFixed !== null && onSeedPropose && !seedPlacementDisabled &&
          <SeedPlanePointer plane={seedPlane} fixedCoordinate={seedFixed}
            axes={document.source.axes} onPropose={onSeedPropose} />}
        {probeActive && probePlane && seedFixed !== null && <SeedPlanePointer plane={probePlane}
          fixedCoordinate={seedFixed} axes={document.source.axes} onPropose={hit => pickProbe(hit)} />}
        {presentation.section && workspace?.obliquePlane && section?.key === sourceKey && section.sample &&
          <FieldObliqueMesh axes={document.source.axes} workspace={workspace} sample={section.sample}
            clippingPlanes={clippingPlanes}
            onPick={!seedPlane && !probePlane && !probeDisabled && onProbeSelect ? hit => pickProbe(hit, true) : undefined} />}
        {seedPlanePosition && <mesh position={seedPlanePosition}
          rotation={pickPlane === "xz" ? [Math.PI / 2, 0, 0] :
            pickPlane === "yz" ? [0, Math.PI / 2, 0] : [0, 0, 0]}>
          <planeGeometry args={[
            (document.source.axes[seedPlaneSize[0]!]!.max -
              document.source.axes[seedPlaneSize[0]!]!.min) * 2 / seedPlaneSpan,
            (document.source.axes[seedPlaneSize[1]!]!.max -
              document.source.axes[seedPlaneSize[1]!]!.min) * 2 / seedPlaneSpan]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.12}
            side={DoubleSide} depthWrite={false} />
        </mesh>}
        {presentation.vectors && <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[geometry.positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[geometry.colors, 3]} />
          </bufferGeometry>
          <lineBasicMaterial vertexColors toneMapped={false} clippingPlanes={clippingPlanes}
            transparent={presentation.opacity < 1} opacity={presentation.opacity} />
        </lineSegments>}
        {presentation.surfaces && surfacePositions.map(({ surface, positions }, index) => positions.length > 0 && <mesh key={index}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
            <bufferAttribute attach="attributes-normal" args={[surface.normals, 3]} />
            <bufferAttribute attach="index" args={[surface.indices, 1]} />
          </bufferGeometry>
          {surface === isosurface ? <meshNormalMaterial side={DoubleSide} transparent opacity={.72 * presentation.opacity}
            clippingPlanes={clippingPlanes} depthWrite={false} /> :
            <meshBasicMaterial side={DoubleSide} transparent opacity={.46 * presentation.opacity} depthWrite={false}
              clippingPlanes={clippingPlanes} color={["#5ed8ef", "#f0ac51", "#ed75a1", "#c7a6ff"][index % 4]} />}
        </mesh>)}
        {presentation.vectors && <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[geometry.stationary, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#f8b44c" size={0.055} sizeAttenuation clippingPlanes={clippingPlanes}
            transparent={presentation.opacity < 1} opacity={presentation.opacity} />
        </points>}
        <lineSegments>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[domainBox, 3]} /></bufferGeometry>
          <lineBasicMaterial color="#94a3b8" transparent opacity={0.7} toneMapped={false} />
        </lineSegments>
        <lineSegments>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[clipBox, 3]} /></bufferGeometry>
          <lineBasicMaterial color="#22d3ee" transparent opacity={0.9} toneMapped={false} />
        </lineSegments>
        {particle && <FieldParticleMarker particle={particle} axes={document.source.axes} clip={clip} />}
        {outline.length > 0 && <lineSegments>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[outline, 3]} /></bufferGeometry>
          <lineBasicMaterial color="#ffc77a" />
        </lineSegments>}
        {probePosition && <mesh position={probePosition}>
          <sphereGeometry args={[0.055, 12, 8]} />
          <meshBasicMaterial color="#fde047" depthTest={false} />
        </mesh>}
        {seedMarkerPosition && <mesh position={seedMarkerPosition}>
          <sphereGeometry args={[0.075, 16, 12]} />
          <meshBasicMaterial color="#fb923c" depthTest={false} />
        </mesh>}
        {presentation.paths && trajectories && advanced && advanced.trace !== "lines" &&
          <FieldTraceSweep artifact={trajectories} document={document} clip={clip} clippingPlanes={clippingPlanes}
            style={advanced.trace} radius={advanced.radius} />}
        {presentation.paths && trajectories && playbackDuration > 0 && <FieldEmitters artifact={trajectories} document={document}
          clippingPlanes={clippingPlanes} clip={clip} emitter={emitter} />}
        {presentation.paths && residence && <lineSegments>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[residence, 3]} /></bufferGeometry>
          <lineBasicMaterial clippingPlanes={clippingPlanes} color="#ffc777" depthTest={false} />
        </lineSegments>}
        {presentation.paths && paths.positions.length > 0 && (!advanced || advanced.trace === "lines") && <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[paths.positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[paths.colors, 3]} />
          </bufferGeometry>
          <lineBasicMaterial vertexColors toneMapped={false} depthTest={false} clippingPlanes={clippingPlanes} />
        </lineSegments>}
        <axesHelper args={[1.15]} />
        <OrbitControls ref={controls} enablePan enableZoom onStart={beginCameraMove}
          onEnd={() => { reportCamera(); refinePreview(); }} />
      </Canvas>
    </div>
    <button type="button" onClick={() => {
      try {
        if (!figureCapture.current) throw new Error("Render the viewer before exporting.");
        void exportFieldFigure(figureCapture.current(), document, workspace?.cameraState,
          `${preset} · ${colorLabel} ${artifact.componentUnits[0] ?? ""}`, { arrows: artifact.verifiedSamples ?? null, levels: surfacePositions.map(p =>
            ({ source: p.surface.source, triangles: p.surface.triangleCount, complete: p.surface.complete })) })
          .then(() => setFigureStatus("Figure PNG and source metadata exported."))
          .catch(error => setFigureStatus(String(error)));
      } catch (error) { setFigureStatus(String(error)); }
    }}>Export publication figure</button>
    {figureStatus && <p role="status">{figureStatus}</p>}
    {project && <label><input type="checkbox" checked={showSeparatrices}
      onChange={event => setShowSeparatrices(event.target.checked)} />Show saved separatrices</label>}
    {trajectories && playbackDuration > 0 && <FieldEmitterPlayback artifact={trajectories} emitter={emitter}
      duration={playbackDuration} clip={clip} showResidence={showResidence} toggleResidence={toggleResidence} />}
    {seedMarkerPosition && <p role="status" data-testid="vector-field3d-3d-seed-marker">
      Proposed 3D seed marker at {proposedSeed!.map((value, axis) =>
        `${document.source.axes[axis]!.label} = ${value.toPrecision(8)} ${document.source.axes[axis]!.unit}`)
        .join(" · ")}.</p>}
    <div role="group" aria-label="3D camera controls" className="vector-field3d-camera-controls">
      <button type="button" onClick={() => moveCamera("left")}>Orbit left</button>
      <button type="button" onClick={() => moveCamera("right")}>Orbit right</button>
      <button type="button" onClick={() => moveCamera("up")}>Orbit up</button>
      <button type="button" onClick={() => moveCamera("down")}>Orbit down</button>
      <button type="button" onClick={() => moveCamera("in")}>Zoom in</button>
      <button type="button" onClick={() => moveCamera("out")}>Zoom out</button>
      <button type="button" onClick={() => moveCamera("reset")}>Reset camera</button>
    </div>
    <p role="status" aria-live="polite" data-testid="vector-field3d-camera-status">{cameraStatus}</p>
    <p role="status" data-testid="vector-field3d-clip-status">Display clip: {visibleCount} of
      {" "}{preview.count} accepted sample positions visible ({artifact.arrows.length} in the full artifact);
      numerical samples are unchanged.
      Camera preset {preset}. Clip box: {clip.map((bounds, axis) =>
        `${document.source.axes[axis]!.label} ${bounds[0]}…${bounds[1]} ${document.source.axes[axis]!.unit}`).join(" · ")}.
      {probe && !pointInsideFieldClip(probe, clip) && " The linked probe is outside the display clip; its coordinates and values remain available."}</p>
    <p>Domain box: {document.source.axes.map(axis =>
      `${axis.label} ${axis.min}…${axis.max} ${axis.unit}`).join(" · ")}. Drag to orbit; scroll to zoom. Axes: {document.source.axes.map(axis =>
      `${axis.label} (${axis.unit})`).join(" · ")}. Components: {artifact.componentUnits.join(" · ")}.
      {presentation.legend && ` Color: ${colorLabel}.`}</p>
    {probe && <p data-testid="vector-field3d-3d-probe">Selected probe: {probe.map((value, index) =>
      `${document.source.axes[index]!.label} = ${value} ${document.source.axes[index]!.unit}`).join(" · ")}.</p>}
    {trajectories && <p>Trajectory overlay: {trajectories.trajectories.length} seed(s),
      {" "}{trajectories.trajectories.map(path => `${path.seedId}: ${path.stopReason}`).join("; ")}.
      Group-colored lines show adaptive numerical approximations.</p>}
    {trajectoryGroups.length > 0 && <div role="group" aria-label="Trajectory group colors"
      data-testid="vector-field3d-trajectory-group-colors">
      {trajectoryGroups.map(id => <span key={id} data-seed-group={id} style={{ marginRight: 12 }}>
        <span aria-hidden="true" style={{ display: "inline-block", width: 14, height: 8,
          marginRight: 4, backgroundColor: seedGroupStyle(document, id).color }} />
        {seedGroupStyle(document, id).name} {seedGroupStyle(document, id).color}
      </span>)}
    </div>}
  </figure>;
}
