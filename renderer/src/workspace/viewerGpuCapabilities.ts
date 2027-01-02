import type { WebGLRenderer } from "three";

const STORAGE_KEY = "math3d.ui.webglPowerPreference.v1";
const renderers = new WeakMap<HTMLCanvasElement, { renderer: WebGLRenderer; label: string }>();

export function normalizeViewerGpuPreference(value: unknown): WebGLPowerPreference {
  return value === "high-performance" || value === "low-power" ? value : "default";
}

export function viewerGpuPreference(): WebGLPowerPreference {
  try { return normalizeViewerGpuPreference(globalThis.localStorage.getItem(STORAGE_KEY)); }
  catch { return "default"; }
}

export function saveViewerGpuPreference(value: WebGLPowerPreference) {
  try { globalThis.localStorage.setItem(STORAGE_KEY, normalizeViewerGpuPreference(value)); return true; }
  catch { return false; }
}

export function observeViewerRenderer(renderer: WebGLRenderer, label: string) {
  renderers.set(renderer.domElement, { renderer, label });
}

export function describeWebGLAdapter(renderer: string, exposed: boolean) {
  if (!exposed) return "Adapter identity unavailable";
  if (/swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(renderer)) return "Software rendering";
  if (/nvidia/i.test(renderer)) return "NVIDIA hardware";
  if (/intel.*(?:uhd|iris|hd graphics)/i.test(renderer)) return "Intel integrated hardware";
  if (/intel|amd|radeon|apple|adreno|mali/i.test(renderer)) return "Hardware renderer";
  return "Acceleration unknown";
}

/** Read existing contexts on request. A diagnostic never creates a canvas or forces a GPU backend. */
export function inspectActiveViewerGpu(root: ParentNode) {
  return Array.from(root.querySelectorAll("canvas")).flatMap((canvas) => {
    const active = renderers.get(canvas);
    if (!active || !canvas.getClientRects().length || canvas.closest("[data-viewer-renderer-pool='idle']")) return [];
    const { renderer, label } = active;
    const gl = renderer.getContext();
    const lost = gl.isContextLost();
    const debug = lost ? null : gl.getExtension("WEBGL_debug_renderer_info");
    const name = lost ? "" : String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    return [{
      label, renderer: name,
      backend: lost ? "Context lost" : describeWebGLAdapter(name, !!debug),
      version: lost ? "" : String(gl.getParameter(gl.VERSION) ?? ""),
      draws: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      timedGpuSamples: !lost && !!gl.getExtension("EXT_disjoint_timer_query_webgl2"),
    }];
  });
}
