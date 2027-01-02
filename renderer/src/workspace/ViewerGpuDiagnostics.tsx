import { useState } from "react";
import { inspectActiveViewerGpu, normalizeViewerGpuPreference, saveViewerGpuPreference, viewerGpuPreference } from "./viewerGpuCapabilities";

export function ViewerGpuDiagnostics() {
  const [views, setViews] = useState<ReturnType<typeof inspectActiveViewerGpu> | null>(null);
  const [desktop, setDesktop] = useState<{ requested: string; v8: string; webgl: string } | null>(null);
  const [preference, setPreference] = useState(viewerGpuPreference);
  const [notice, setNotice] = useState("");

  const inspect = async () => {
    setViews(inspectActiveViewerGpu(document));
    try {
      const info = await window.appDiagnostics?.getSystemInfo();
      const rendering = info?.rendering as { requested?: string; v8?: string; webgl?: string } | undefined;
      if (rendering) setDesktop({ requested: rendering.requested ?? "unknown", v8: rendering.v8 ?? "unknown", webgl: rendering.webgl ?? "unknown" });
    } catch { setDesktop(null); }
  };
  return <details>
    <summary>Rendering diagnostics</summary>
    <label>Graphics power preference <select value={preference} onChange={(event) => {
      const next = normalizeViewerGpuPreference(event.target.value);
      if (!saveViewerGpuPreference(next)) { setNotice("The graphics preference could not be saved."); return; }
      setPreference(next);
      setNotice("Preference saved for the next launch. The operating system may choose a different adapter.");
    }}>
      <option value="default">Automatic</option>
      <option value="high-performance">Prefer performance</option>
      <option value="low-power">Prefer low power</option>
    </select></label>
    <button type="button" onClick={() => void inspect()}>Inspect active viewers</button>
    {notice && <p role="status">{notice}</p>}
    {views && <section aria-label="Active graphics backends">
      <p>WebAssembly {typeof WebAssembly === "object" ? "available" : "unavailable"}.</p>
      {desktop && <p>Electron WebGL {desktop.webgl} · launch mode {desktop.requested} · V8 {desktop.v8}.</p>}
      {!views.length && <p>Open a native 3D viewer to inspect its context.</p>}
      {views.map((view, index) => <div key={index}>
        <strong>{view.label} · {view.backend}</strong>
        {view.renderer && <p>{view.renderer} · {view.version}</p>}
        <p>{view.draws} draws · {view.triangles} triangles · {view.geometries} geometries · {view.textures} textures.
          {view.timedGpuSamples && " GPU timer queries available."}</p>
      </div>)}
    </section>}
  </details>;
}
