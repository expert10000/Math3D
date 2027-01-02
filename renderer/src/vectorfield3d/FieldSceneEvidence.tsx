import { useEffect, useMemo, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { Color, SRGBColorSpace, WebGLRenderTarget, type Plane } from "three";
import type { VectorField3DDocument } from "@math3d/core";
import { fieldPointToWorld } from "./fieldSeedPlacement3D";
import type { FieldPointOverlay } from "./FieldFtleMap";

export type FieldSceneCapture = () => HTMLCanvasElement;
export type FieldSceneCamera = Readonly<{ position: readonly number[]; quaternion: readonly number[];
  projection: readonly number[]; type: string }>;
export function FieldSceneCaptureSlot({ capture, cameraEvidence }: { capture: RefObject<FieldSceneCapture | null>;
  cameraEvidence?: RefObject<FieldSceneCamera | null> }) {
  const { gl, camera, scene } = useThree();
  useEffect(() => {
    capture.current = () => {
      const { width, height } = gl.domElement;
      if (!width || !height || gl.getContext().isContextLost()) throw new Error("The current viewer is unavailable.");
      const scale = 2000 / Math.max(width, height);
      const target = new WebGLRenderTarget(Math.max(1, Math.round(width * scale)),
        Math.max(1, Math.round(height * scale)));
      target.texture.colorSpace = SRGBColorSpace;
      const old = gl.getRenderTarget();
      try {
        gl.setRenderTarget(target); gl.render(scene, camera);
        if (cameraEvidence) cameraEvidence.current = { position: camera.position.toArray(),
          quaternion: camera.quaternion.toArray(), projection: camera.projectionMatrix.toArray(), type: camera.type };
        const pixels = new Uint8Array(target.width * target.height * 4);
        gl.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
        const canvas = window.document.createElement("canvas");
        canvas.width = target.width; canvas.height = target.height;
        const ctx = canvas.getContext("2d")!;
        const image = ctx.createImageData(target.width, target.height), stride = target.width * 4;
        for (let y = 0; y < target.height; y++)
          image.data.set(pixels.subarray(y * stride, (y + 1) * stride), (target.height - 1 - y) * stride);
        ctx.putImageData(image, 0, 0);
        return canvas;
      } finally { gl.setRenderTarget(old); target.dispose(); }
    };
    return () => { capture.current = null; };
  }, [camera, cameraEvidence, capture, gl, scene]);
  return null;
}

export function FieldSceneTraces({ axes, traces, clippingPlanes }: {
  axes: VectorField3DDocument["source"]["axes"];
  traces: readonly (readonly FieldPointOverlay["position"][])[];
  clippingPlanes: Plane[];
}) {
  const positions = useMemo(() => new Float32Array(traces.flatMap(trace => trace.slice(1).flatMap((point, index) =>
    [...fieldPointToWorld(trace[index]!, axes), ...fieldPointToWorld(point, axes)]))), [axes, traces]);
  return positions.length ? <lineSegments>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <lineBasicMaterial clippingPlanes={clippingPlanes} color="#feab60" />
  </lineSegments> : null;
}

export function FieldScenePoints({ axes, points }: {
  axes: VectorField3DDocument["source"]["axes"]; points: readonly FieldPointOverlay[];
}) {
  const geometry = useMemo(() => ({
    positions: new Float32Array(points.flatMap(p => fieldPointToWorld(p.position, axes))),
    colors: new Float32Array(points.flatMap(p => new Color(p.color).toArray())),
  }), [points, axes]);
  return points.length ? <points>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[geometry.positions, 3]} />
      <bufferAttribute attach="attributes-color" args={[geometry.colors, 3]} />
    </bufferGeometry>
    <pointsMaterial size={.04} vertexColors depthTest={false} />
  </points> : null;
}
