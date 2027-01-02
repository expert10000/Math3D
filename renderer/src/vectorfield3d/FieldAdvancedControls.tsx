import { useEffect, useRef, useState } from "react";
import type { FieldAdvancedDisplay, Math3DProject, VectorField3DDocument, VectorField3DIsosurface } from "@math3d/core";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import { runScientificReduction } from "./runFieldTimeline";

type SurfaceSet = { key: string; surfaces: readonly VectorField3DIsosurface[] };
type View = NonNullable<VectorField3DDocument["workspace"]>;
export function useFieldSurfaceSet(document: VectorField3DDocument, view: View,
  display: FieldAdvancedDisplay, project?: Math3DProject | null) {
  const [delivery, setDelivery] = useState<SurfaceSet>();
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const key = JSON.stringify([document.identity, view.clipBounds, view.isosurfaceTriangleBudget,
    display.levels, project?.identity]);
  useEffect(() => {
    const invalidate = () => { controller.current?.abort(); setDelivery(undefined); setRetry(n => n + 1); };
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, invalidate);
    return () => window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, invalidate);
  }, []);
  useEffect(() => {
    if (!display.levels.length) { setStatus(""); setDelivery(undefined); return; }
    const job = new AbortController();
    controller.current = job;
    setStatus("Extracting bounded speed levels…");
    void (async () => {
      try {
        const transfer = document.source.field.kind === "scientific-bundle" ?
          await loadVerifiedVectorFieldTransfer(document, undefined, project ? { project } : undefined) : undefined;
        const surfaces = await runScientificReduction<VectorField3DIsosurface[]>({ multipleSurfaces: {
          document, clip: view.clipBounds, budget: view.isosurfaceTriangleBudget, levels: display.levels, transfer,
        } }, job.signal);
        if (!job.signal.aborted) {
          setDelivery({ key, surfaces });
          setStatus(surfaces.map((s, i) => `${display.levels[i]}: ${s.triangleCount} triangles${s.complete ? "" : " (truncated)"}`).join(" · "));
        }
      } catch (error) { if (!job.signal.aborted) setStatus(String(error)); }
    })();
    return () => job.abort();
  }, [key, retry]);
  return { surfaces: delivery?.key === key ? delivery.surfaces : [], status,
    cancel: () => { controller.current?.abort(); setStatus("Extraction cancelled."); setDelivery(undefined); },
    retry: () => setRetry(n => n + 1) };
}

export function FieldAdvancedControls({ display, view, change, extraction, unit }: {
  display: FieldAdvancedDisplay; view: View; change: (patch: Partial<FieldAdvancedDisplay>) => void;
  extraction: ReturnType<typeof useFieldSurfaceSet>; unit: string;
}) {
  const [levels, setLevels] = useState(display.levels.join(", "));
  const [normal, setNormal] = useState("1, 0, 0");
  const [error, setError] = useState("");
  return <details className="fex-analysis"><summary>Volume, surfaces and flow geometry</summary>
    <label>Speed isosurface levels ({unit}) <input value={levels}
      placeholder="0.5, 1, 1.5" onChange={event => setLevels(event.target.value)} /></label>
    <button type="button" onClick={() => {
      const next = levels.trim() ? [...new Set(levels.trim().split(/[ ,]+/).map(Number))].sort((a, b) => a - b) : [];
      if (next.length > 4 || next.some(n => !Number.isFinite(n) || n < 0 || n > 1e9))
        return setError("Enter up to four finite nonnegative levels.");
      change({ levels: next }); extraction.retry(); setError("");
    }}>Apply speed levels</button>
    {extraction.status && <p role="status">{extraction.status}</p>}
    {extraction.status.startsWith("Extracting") &&
      <button type="button" onClick={extraction.cancel}>Cancel surface extraction</button>}
    <label>Clip normal x, y, z <input value={normal} onChange={event => setNormal(event.target.value)} /></label>
    <button type="button" disabled={display.planes.length >= 3} onClick={() => {
      const n = normal.trim().split(/[ ,]+/).map(Number);
      if (n.length !== 3 || !n.every(x => Number.isFinite(x) && Math.abs(x) <= 1e12) || !Math.hypot(...n))
        return setError("Enter a finite nonzero clip normal.");
      change({ planes: [...display.planes, { normal: [n[0]!, n[1]!, n[2]!],
        origin: view.probe ?? view.sliceCoordinates }] }); setError("");
    }}>Clip through physical probe</button>
    <p>Keep the positive side of each plane. Their outlines meet at intersection edges.</p>
    {display.planes.map((plane, index) => <div key={index}>
      ({plane.origin.join(", ")}) · n ({plane.normal.join(", ")})
      <button type="button" onClick={() => change({ planes: display.planes.map((p, i) => i === index ?
        { ...p, normal: [-p.normal[0], -p.normal[1], -p.normal[2]] } : p) })}>Flip plane {index + 1}</button>
      <button type="button" onClick={() =>
        change({ planes: display.planes.filter((_, i) => i !== index) })}>Remove plane {index + 1}</button>
    </div>)}
    <label>Trajectory representation <select value={display.trace} onChange={event => {
      const trace = event.target.value;
      if (trace === "lines" || trace === "tubes" || trace === "ribbons") change({ trace });
    }}><option value="lines">Lines</option><option value="tubes">Variable-radius tubes</option>
      <option value="ribbons">Transported ribbons</option></select></label>
    <label>Maximum trace radius (% of domain span) <input type="range" min={.1} max={10}
      step={.1} value={display.radius * 100} onChange={event =>
        change({ radius: event.target.valueAsNumber / 100 })} /></label>
    {error && <p role="alert">{error}</p>}
  </details>;
}
