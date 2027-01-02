import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { BackSide, Data3DTexture, DataTexture, GLSL3, LinearFilter,
  RedFormat, RGBAFormat, Vector2, Vector3, type ShaderMaterial } from "three";
import type { FieldAdvancedDisplay, FieldClipPlane, FieldVolumeStop, Graph2DScientificVolume, ScientificCoordinateSystem } from "@math3d/core";
import { packRayVolume, volumePalette } from "./fieldVolumeModel";
import { FieldVolumeSliceFallback } from "./FieldVolumeSliceFallback";
import { FieldSceneCaptureSlot, type FieldSceneCamera, type FieldSceneCapture } from "./FieldSceneEvidence";
import { exportFieldFigurePlate } from "./fieldFigureExport";
import type { FieldPresentation, ScientificFieldDocument } from "@math3d/core";
import { FieldGpuReadout, volumeRaySteps, type FieldGpuMetrics } from "./FieldGpuReadout";
import { useFieldVolumePacking } from "./useFieldVolumePacking";

const vertexShader = `
out vec3 localPosition;
void main() {
  localPosition = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const fragmentShader = `
precision highp sampler3D;
uniform sampler3D voxels;
uniform sampler2D palette;
uniform vec3 halfSize, samples, source;
uniform vec2 domain;
uniform int raySteps;
uniform float opticalScale, lighting;
uniform vec3 clipNormals[3];
uniform float clipOffsets[3];
uniform int clipCount;
in vec3 localPosition;
out vec4 result;
vec3 texturePoint(vec3 p) {
  vec3 native = clamp(.5 + .5 * p / halfSize, 0., 1.) * (source - 1.);
  vec3 guess = floor(native * (samples - 1.) / (source - 1.));
  vec3 left = floor(guess * (source - 1.) / (samples - 1.) + .5);
  guess = max(vec3(0.), guess - (vec3(1.) - step(left, native)));
  left = floor(guess * (source - 1.) / (samples - 1.) + .5);
  // Rounded overview nodes can fall on either side of the uniform estimate.
  vec3 right = floor(min(guess + 1., samples - 1.) * (source - 1.) / (samples - 1.) + .5);
  vec3 next = step(right, native) * (vec3(1.) - step(samples - 1., guess));
  guess += next;
  left = mix(left, right, next);
  right = floor(min(guess + 1., samples - 1.) * (source - 1.) / (samples - 1.) + .5);
  return (guess + clamp((native - left) / max(right - left, vec3(1.)), 0., 1.) + .5) / samples;
}
void main() {
  vec3 direction = normalize(localPosition - cameraPosition);
  vec3 safe = mix(vec3(1.e-7), vec3(-1.e-7), lessThan(direction, vec3(0.)));
  vec3 inv = 1. / mix(safe, direction, greaterThan(abs(direction), vec3(1.e-7)));
  vec3 a = (-halfSize - cameraPosition) * inv, b = (halfSize - cameraPosition) * inv;
  vec3 front = min(a,b), back = max(a,b);
  float start = max(0., max(front.x, max(front.y, front.z)));
  float end = min(back.x, min(back.y, back.z));
  for (int i = 0; i < 3; i++) {
    if (i >= clipCount) break;
    float side = dot(clipNormals[i], cameraPosition) + clipOffsets[i];
    float slope = dot(clipNormals[i], direction);
    if (abs(slope) < 1.e-7) {
      if (side < 0.) discard;
    } else if (slope > 0.) {
      start = max(start, -side / slope);
    } else {
      end = min(end, -side / slope);
    }
  }
  if (end <= start) discard;
  float stride = (end - start) / float(raySteps);
  vec4 sum = vec4(0.);
  for (int i = 0; i < 160; i++) {
    if (i >= raySteps || sum.a > .99) break;
    vec3 p = cameraPosition + (start + (float(i) + .5) * stride) * direction;
    float value = texture(voxels, texturePoint(p)).r;
    float u = clamp(domain.x + value * domain.y, 0., 1.);
    vec4 c = texture(palette, vec2((u * 255. + .5) / 256., .5));
    if (lighting > 0. && c.a > .01) {
      vec3 d = 2. * halfSize / (samples - 1.);
      vec3 gradient = vec3(
        texture(voxels, texturePoint(p + vec3(d.x,0,0))).r - texture(voxels, texturePoint(p - vec3(d.x,0,0))).r,
        texture(voxels, texturePoint(p + vec3(0,d.y,0))).r - texture(voxels, texturePoint(p - vec3(0,d.y,0))).r,
        texture(voxels, texturePoint(p + vec3(0,0,d.z))).r - texture(voxels, texturePoint(p - vec3(0,0,d.z))).r) / d;
      float diffuse = length(gradient) > 1.e-6 ? abs(dot(normalize(gradient), direction)) : 0.;
      c.rgb *= mix(1., .38 + .62 * diffuse, lighting);
    }
    float a = 1. - pow(1. - min(.999, c.a), stride * 32. * opticalScale);
    sum += (1. - sum.a) * vec4(c.rgb * a, a);
  }
  result = vec4(sum.rgb / max(sum.a, 1.e-6), sum.a);
}`;

class RayBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function RayMesh({ volume, coordinate, packed, stops, steps, planes, range, onUnavailable, opacity, lighting }: {
  volume: Graph2DScientificVolume; coordinate: ScientificCoordinateSystem;
  packed: ReturnType<typeof packRayVolume>; stops: readonly FieldVolumeStop[]; steps: number;
  range: readonly [number, number]; onUnavailable: (reason: string) => void;
  opacity: number; lighting: number;
  planes: readonly FieldClipPlane[];
}) {
  const renderer = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  const material = useRef<ShaderMaterial>(null);
  const context = renderer.getContext();
  const maximum = "MAX_3D_TEXTURE_SIZE" in context ? Number(context.getParameter(context.MAX_3D_TEXTURE_SIZE)) : 0;
  const supported = maximum > 0 && volume.sampleShape.every(n => n <= maximum);
  useEffect(() => {
    if (!supported) onUnavailable(maximum ? "Texture exceeds the WebGL 3D limit." : "WebGL2 3D textures are unavailable.");
    const canvas = renderer.domElement;
    const lost = () => onUnavailable("WebGL context lost.");
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [renderer, supported, maximum, onUnavailable]);
  const texture = useMemo(() => {
    const result = new Data3DTexture(packed.bytes, ...volume.sampleShape);
    result.format = RedFormat;
    result.minFilter = result.magFilter = LinearFilter;
    result.needsUpdate = true;
    return result;
  }, [packed, volume]);
  const paletteData = useMemo(() => new Uint8Array(256 * 4), []);
  const palette = useMemo(() => {
    const result = new DataTexture(paletteData, 256, 1, RGBAFormat);
    result.minFilter = result.magFilter = LinearFilter; result.needsUpdate = true;
    return result;
  }, [paletteData]);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => () => palette.dispose(), [palette]);
  const settings = useMemo(() => {
    const extents = volume.sourceShape.map((n, i) => (n - 1) * coordinate.spacing[i]!);
    const largest = Math.max(...extents), half = new Vector3(...extents).divideScalar(largest);
    const normals = Array.from({ length: 3 }, (_, i) => planes[i] ?
      new Vector3(...planes[i]!.normal).normalize() : new Vector3());
    const offsets = normals.map((normal, i) => {
      const plane = planes[i];
      if (!plane) return 0;
      const origin = plane.origin.map((n, d) => 2 * (n - coordinate.origin[d]! - extents[d]! / 2) / largest);
      return -normal.dot(new Vector3(...origin));
    });
    const width = range[1] - range[0];
    return { voxels: { value: texture }, palette: { value: palette }, halfSize: { value: half },
      samples: { value: new Vector3(...volume.sampleShape) }, source: { value: new Vector3(...volume.sourceShape) },
      domain: { value: new Vector2(width ? (packed.low - range[0]) / width : .5,
        width ? (packed.high - packed.low) / width : 0) }, raySteps: { value: steps },
      clipNormals: { value: normals }, clipOffsets: { value: offsets }, clipCount: { value: planes.length },
      opticalScale: { value: 1 }, lighting: { value: 0 } };
  }, [volume, coordinate, range, packed, texture, palette, steps, planes]);
  // Three caches the initial uniform dictionary for a linked program. Keep its
  // entries stable and replace only their values when the physical controls move.
  const uniforms = useRef(settings).current;
  useLayoutEffect(() => {
    uniforms.voxels.value = texture;
    uniforms.halfSize.value.copy(settings.halfSize.value);
    uniforms.samples.value.copy(settings.samples.value);
    uniforms.source.value.copy(settings.source.value);
    uniforms.domain.value.copy(settings.domain.value);
    uniforms.raySteps.value = steps;
    uniforms.opticalScale.value = opacity;
    uniforms.lighting.value = lighting;
    uniforms.clipNormals.value = settings.clipNormals.value;
    uniforms.clipOffsets.value = settings.clipOffsets.value;
    uniforms.clipCount.value = planes.length;
    paletteData.set(volumePalette(stops));
    palette.needsUpdate = true;
    if (material.current) material.current.uniformsNeedUpdate = true;
    invalidate();
  }, [uniforms, settings, steps, planes.length, stops, texture, palette, paletteData, invalidate, opacity, lighting]);
  if (!supported) return null;
  return <mesh>
    <boxGeometry args={settings.halfSize.value.clone().multiplyScalar(2).toArray()} />
    <shaderMaterial ref={material} glslVersion={GLSL3} vertexShader={vertexShader} fragmentShader={fragmentShader}
      uniforms={uniforms} side={BackSide} transparent depthWrite={false} toneMapped={false} />
  </mesh>;
}

export function FieldRayVolume({ volume, coordinate, label, unit, range, fallback, display, clipCompatible,
  probe, change, scientificDocument, presentation }: {
  volume: Graph2DScientificVolume; coordinate: ScientificCoordinateSystem; label: string; unit: string;
  range: readonly [number, number]; fallback: ReactNode; display: FieldAdvancedDisplay;
  clipCompatible: boolean;
  probe?: readonly [number, number, number];
  change: (patch: Partial<FieldAdvancedDisplay>) => void;
  scientificDocument: ScientificFieldDocument;
  presentation: FieldPresentation;
}) {
  const [unavailable, setUnavailable] = useState("");
  const [moving, setMoving] = useState(false);
  const motionTimer = useRef<number | undefined>(undefined);
  const dragging = useRef(false);
  const trackMotion = () => {
    setMoving(true);
    window.clearTimeout(motionTimer.current);
    if (!dragging.current) motionTimer.current = window.setTimeout(() => setMoving(false), 120);
  };
  useEffect(() => () => window.clearTimeout(motionTimer.current), []);
  const [inspect, setInspect] = useState(false);
  const [metrics, setMetrics] = useState<FieldGpuMetrics>();
  const publish = useRef(setMetrics);
  const [attempt, setAttempt] = useState(0);
  const [exportStatus, setExportStatus] = useState("");
  const capture = useRef<FieldSceneCapture | null>(null);
  const camera = useRef<FieldSceneCamera | null>(null);
  const { volumeMode: mode, volumeSteps: configured, volumeStops: stops } = display;
  const steps = volumeRaySteps(configured, presentation.quality, moving);
  const setStops = (next: readonly FieldVolumeStop[]) => change({ volumeStops: next });
  const supportedFrame = coordinate.kind === "cartesian" &&
    coordinate.axes.every(axis => axis.unit === coordinate.axes[0]?.unit);
  const { packed, pending, reason, cancel, retry } = useFieldVolumePacking(volume, mode === "ray" && supportedFrame);
  const extents = volume.sourceShape.map((n, i) => (n - 1) * coordinate.spacing[i]!);
  const point = probe?.map((value, i) => 2 * (value - coordinate.origin[i]! - extents[i]! / 2) /
    Math.max(...extents)) as [number, number, number] | undefined;
  const fallbackMessage = <><p role="status">WebGL ray volume unavailable. Displaying verified samples. {
    unavailable || reason || (packed ? "WebGL initialization failed." : "This coordinate frame or lattice has no supported ray texture.")}</p>
    {supportedFrame && (packed || reason) && mode === "ray" && <button type="button" onClick={() => {
      if (!packed) retry();
      setExportStatus(""); setUnavailable(""); setMoving(false); setMetrics(undefined); setAttempt(n => n + 1);
    }}>Retry WebGL volume</button>}
    <FieldVolumeSliceFallback volume={volume} coordinate={coordinate} label={label} unit={unit} range={range} /></>;
  const save = async () => {
    setExportStatus("");
    try {
      if (!packed || !capture.current) throw new Error("Render the verified ray volume before exporting.");
      const image = capture.current();
      const axes = coordinate.axes.map((axis, i) =>
        `${axis.name} [${axis.unit}]: ${coordinate.origin[i]}…${coordinate.origin[i]! + extents[i]!}`).join("   ");
      await exportFieldFigurePlate(image, { title: label, axes, identity: scientificDocument.identity,
        detail: `Verified ray volume · ${volume.sampleShape.join(" × ")} · ${steps} steps`,
        name: "field-scalar-volume-figure", palette: { stops, range, unit },
        metadata: { format: "math3d.field-scalar-volume-figure", version: 1, unit, coordinates: coordinate,
          source: scientificDocument.source, camera: camera.current, probe,
          verification: { sceneFingerprint: volume.fingerprint, datasetId: volume.datasetId, component: volume.component,
            resourceSha256: volume.resourceSha256, sampleSha256: volume.sampleSha256, sourceShape: volume.sourceShape,
            sampleShape: volume.sampleShape, verifiedOverview: volume.verifiedOverview },
          rendering: { method: "webgl2-physical-ray", steps, range, stops, quantization: packed.quantization,
            opacity: presentation.opacity, lighting: presentation.lighting, quality: presentation.quality,
            clipPlanes: clipCompatible ? display.planes : [] } },
      });
      setExportStatus("Scalar volume PNG and source metadata exported.");
    } catch (error) { setExportStatus(error instanceof Error ? error.message : String(error)); }
  };
  return <>
    <label>Volume representation <select value={mode} onChange={event =>
      change({ volumeMode: event.target.value === "ray" ? "ray" : "points" })}>
      <option value="ray">WebGL ray volume</option><option value="points">Verified points</option>
    </select></label>
    {mode === "ray" && packed && !unavailable ? <RayBoundary key={attempt} fallback={fallbackMessage}>
      <figure aria-label={`Verified volume for ${label}`} className="graph2d-scientific-volume">
        <figcaption>{label} ({unit}) · {volume.sampleShape.join(" × ")} verified samples</figcaption>
        <div data-testid="field-ray-volume" style={{ height: 360, background: "#0d1726" }}>
        <Canvas camera={{ position: [2.4, 2.2, 2.4], fov: 50 }} frameloop="demand" dpr={[1, 1.5]}
          onCreated={({ gl }) => { gl.debug.onShaderError = () => setUnavailable("Ray shader did not compile."); }}>
          <FieldSceneCaptureSlot capture={capture} cameraEvidence={camera} />
          <FieldGpuReadout publish={publish} enabled={inspect} moving={moving} />
          <RayMesh volume={volume} coordinate={coordinate} packed={packed} range={range} stops={stops}
            planes={clipCompatible ? display.planes : []}
            steps={steps} opacity={presentation.opacity} lighting={presentation.lighting} onUnavailable={setUnavailable} />
          {point && <mesh position={point} renderOrder={2}>
            <sphereGeometry args={[.028, 12, 8]} />
            <meshBasicMaterial color="#fff4ba" depthTest={false} transparent />
          </mesh>}
          <OrbitControls onStart={() => { dragging.current = true; trackMotion(); }} onChange={trackMotion}
            onEnd={() => { dragging.current = false; trackMotion(); }} />
        </Canvas>
        </div>
      </figure>
      <p>Verified {volume.sampleShape.join(" × ")} lattice · upload {packed.bytes.byteLength} bytes ·
        intensity quantization step {packed.quantization.toPrecision(4)} {unit}.</p>
      <button type="button" onClick={() => void save()}>Export scalar volume figure</button>
      {exportStatus && <p role="status">{exportStatus}</p>}
      <details onToggle={event => setInspect(event.currentTarget.open)}><summary>GPU diagnostics</summary>
        <p>{metrics?.renderer ?? "Reading WebGL capabilities"} · {metrics?.backend}.</p>
        {metrics && <p>{metrics.version} · floating-point color targets {metrics.floatTargets ? "available" : "unavailable"}.</p>}
        <p>{steps} active ray steps · {metrics?.maxTexture} maximum 3D texture dimension · {
          packed.bytes.byteLength + 1024} estimated bytes for scalar and transfer textures.</p>
        <p>{metrics?.width} × {metrics?.height} drawing buffer · frame interval {
          metrics?.intervalMs == null ? "awaiting camera motion" : `${metrics.intervalMs.toFixed(1)} ms`}.</p>
      </details>
      <details><summary>Volume transfer function</summary>
        <label>Ray steps <input type="range" min={32} max={160} step={16} value={configured}
          onChange={event => change({ volumeSteps: event.target.valueAsNumber })} /></label>
        {presentation.legend && <p>Color and opacity across {range[0].toPrecision(5)} to {range[1].toPrecision(5)} {unit}.</p>}
        {stops.map((stop, i) => <fieldset key={i}>
          <legend>Transfer stop {i + 1}</legend>
          <label>Position <input type="number" step=".01" min={i ? stops[i - 1]!.position + .01 : 0}
            max={i < stops.length - 1 ? stops[i + 1]!.position - .01 : 1}
            disabled={i === 0 || i === stops.length - 1} value={stop.position} onChange={event => {
              const position = event.target.valueAsNumber;
              if (position > stops[i - 1]!.position && position < stops[i + 1]!.position)
                setStops(stops.map((s, j) => j === i ? { ...s, position } : s));
            }} /></label>
          <label>Color <input type="color" value={stop.color}
            onChange={event => setStops(stops.map((s, j) => j === i ? { ...s, color: event.target.value } : s))} /></label>
          <label>Opacity <input type="range" min={0} max={1} step=".01" value={stop.opacity}
            onChange={event => setStops(stops.map((s, j) => j === i ? { ...s, opacity: event.target.valueAsNumber } : s))} /></label>
          {i > 0 && i < stops.length - 1 && <button type="button" onClick={() =>
            setStops(stops.filter((_, j) => j !== i))}>Remove stop</button>}
        </fieldset>)}
        <button type="button" disabled={stops.length >= 8} onClick={() => {
          const index = stops.slice(1).reduce((best, stop, i) =>
            stop.position - stops[i]!.position > stops[best + 1]!.position - stops[best]!.position ? i : best, 0);
          const left = stops[index]!, right = stops[index + 1]!;
          setStops([...stops.slice(0, index + 1), { position: (left.position + right.position) / 2,
            color: left.color, opacity: (left.opacity + right.opacity) / 2 }, ...stops.slice(index + 1)]);
        }}>Add transfer stop</button>
      </details>
    </RayBoundary> : mode === "ray" ? pending ? <>
      <p role="status">Preparing the verified ray texture in a worker. Physical slice preview is available.</p>
      <button type="button" onClick={cancel}>Cancel ray texture preparation</button>
      <FieldVolumeSliceFallback volume={volume} coordinate={coordinate} label={label} unit={unit} range={range} />
    </> : fallbackMessage :
      <RayBoundary key="points" fallback={fallbackMessage}>{fallback}</RayBoundary>}
  </>;
}
