import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { RefObject } from "react";

export type FieldGpuMetrics = Readonly<{ renderer: string; backend: string; maxTexture: number;
  width: number; height: number; intervalMs: number | null; version: string; floatTargets: boolean }>;

export function FieldGpuReadout({ publish, enabled, moving }: {
  publish: RefObject<(metrics: FieldGpuMetrics) => void>; enabled: boolean; moving: boolean;
}) {
  const renderer = useThree(state => state.gl);
  const previous = useRef(0);
  const observations = useRef<number[]>([]);
  const release = useRef<(intervalMs: number | null) => void>(() => {});
  useEffect(() => {
    if (!enabled) return;
    previous.current = 0;
    observations.current = [];
    const gl = renderer.getContext();
    const details = gl.getExtension("WEBGL_debug_renderer_info");
    const device = String(gl.getParameter(details?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    const version = String(gl.getParameter(gl.VERSION));
    const floatTargets = !!gl.getExtension("EXT_color_buffer_float");
    release.current = intervalMs => publish.current({ renderer: device,
      backend: /swiftshader|llvmpipe|software/i.test(device) ? "software WebGL2" :
        details ? "WebGL2" : "WebGL2 · renderer identity unavailable",
      maxTexture: "MAX_3D_TEXTURE_SIZE" in gl ? Number(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)) : 0,
      width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, intervalMs, version, floatTargets });
    release.current(null);
  }, [enabled, renderer, publish]);
  const publishIntervals = () => {
    const sorted = observations.current.splice(0).sort((a, b) => a - b);
    if (sorted.length < 2) return;
    const mid = Math.floor(sorted.length / 2);
    release.current(sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2);
  };
  useEffect(() => {
    previous.current = 0;
    if (enabled && !moving) publishIntervals();
  }, [enabled, moving]);
  useFrame(() => {
    if (!enabled || !moving) return;
    const now = performance.now();
    if (previous.current > 0) observations.current.push(now - previous.current);
    previous.current = now;
    if (observations.current.length === 16) publishIntervals();
  });
  return null;
}

export function volumeRaySteps(configured: number, quality: "adaptive" | "full" | "draft", moving: boolean) {
  return quality === "draft" ? 32 :
    quality === "adaptive" && moving ? Math.max(32, Math.floor(configured / 3)) : configured;
}

export function glyphColor(t: number, palette: "cool-warm" | "viridis" | "gray"): number[] {
  const u = Math.max(0, Math.min(1, t));
  if (palette === "gray") return [u, u, u];
  if (palette === "cool-warm") return [.16 + .76 * u, .58 - .31 * u, .92 - .65 * u];
  const stops = [[.267, .005, .329], [.23, .322, .545], [.128, .567, .551], [.369, .789, .383], [.993, .906, .144]];
  const from = Math.min(3, Math.floor(u * 4)), f = u * 4 - from;
  return stops[from]!.map((n, i) => n + f * (stops[from + 1]![i]! - n));
}
