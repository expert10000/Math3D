import { useEffect, useRef, useState } from "react";
import type { VectorField3DDocument, VectorField3DIsosurface, Math3DProject } from "@math3d/core";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import { runScientificReduction } from "./runFieldTimeline";
import type { extractDifferenceSurface } from "./fieldDifferenceSurface";
import { exportVectorField3DIsosurfaceGltf } from "./exportVectorField3DIsosurface";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";

type Surface = ReturnType<typeof extractDifferenceSurface>;
export function FieldDifferenceSurfaceControls({ a, b, project, onPreview }: {
  a: VectorField3DDocument; b: VectorField3DDocument; project: Math3DProject;
  onPreview: (surface: VectorField3DIsosurface | null) => void;
}) {
  const [level, setLevel] = useState(.5);
  const [surface, setSurface] = useState<Surface>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const job = useRef<AbortController | null>(null);
  const clear = () => { job.current?.abort(); setSurface(undefined); setBusy(false); setMessage(""); onPreview(null); };
  useEffect(() => {
    window.addEventListener("focus", clear); window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, clear);
    return () => { job.current?.abort(); onPreview(null); window.removeEventListener("focus", clear);
      window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, clear); };
  }, [onPreview]);
  const run = async () => {
    clear(); const controller = new AbortController(); job.current = controller; setBusy(true);
    try {
      if (!Number.isFinite(level) || level < 0 || !a.workspace) throw new RangeError("Enter a nonnegative difference level.");
      const transfer = (d: VectorField3DDocument) => d.source.field.kind === "scientific-bundle" ?
        loadVerifiedVectorFieldTransfer(d, undefined, { project }) : undefined;
      const left = await transfer(a); controller.signal.throwIfAborted();
      const right = await transfer(b); controller.signal.throwIfAborted();
      const result = await runScientificReduction<Surface>({ differenceSurface: { a, b, level,
        budget: a.workspace.isosurfaceTriangleBudget, clip: a.workspace.clipBounds,
        transfers: { a: left, b: right } } }, controller.signal);
      if (!controller.signal.aborted) { setSurface(result); onPreview(result.geometry); }
    } catch (error) { if (!controller.signal.aborted) setMessage(String(error)); }
    finally { if (controller === job.current) setBusy(false); }
  };
  return <details><summary>Pinned A/B difference isosurface</summary>
    <p>{a.metadata.title} − {b.metadata.title} · vector-difference norm on matching physical grids.
      Preview arrows to display the surface.</p>
    <label>Difference level <input type="number" step="any" min={0} value={level}
      onChange={event => { clear(); setLevel(event.target.valueAsNumber); }} /></label>
    <button type="button" disabled={busy} onClick={() => void run()}>Extract difference surface</button>
    {busy && <button type="button" onClick={clear}>Cancel difference surface</button>}
    {surface && <><p role="status">{surface.geometry.triangleCount} triangles ·
      sampled range {surface.provenance.range.join("…")} {surface.provenance.unit} · {
      surface.geometry.complete ? "complete" : surface.geometry.limitReason}</p>
      <button type="button" disabled={!surface.geometry.triangleCount} onClick={() =>
        downloadGraph2DResultJson("field-difference.gltf",
          JSON.parse(exportVectorField3DIsosurfaceGltf(surface.geometry, surface.provenance)))}>
        Export difference Mesh with source pair</button>
      <button type="button" onClick={clear}>Hide difference surface</button></>}
    {message && <p role="alert">{message}</p>}</details>;
}
