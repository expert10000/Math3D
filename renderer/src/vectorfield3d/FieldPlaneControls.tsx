import { useState } from "react";
import type { VectorField3DWorkspace, VectorField3DDocument } from "@math3d/core";

export function FieldPlaneControls({ document, view, change }: { document: VectorField3DDocument;
  view: VectorField3DWorkspace; change: (plane?: VectorField3DWorkspace["obliquePlane"]) => void }) {
  const [normal, setNormal] = useState(view.obliquePlane?.normal.join(", ") ?? "1, 1, 1");
  const [message, setMessage] = useState("");
  const origin = view.probe ?? view.sliceCoordinates;
  return <details><summary>Oblique field slice</summary>
    <label>Physical normal (x, y, z) <input value={normal} onChange={event => setNormal(event.target.value)} /></label>
    <button type="button" onClick={() => {
      const n = normal.trim().split(/[ ,]+/).map(Number);
      if (n.length !== 3 || n.some(v => !Number.isFinite(v) || Math.abs(v) > 1e9) || !Math.hypot(...n) ||
          document.source.axes.some(a => a.unit !== document.source.axes[0].unit)) {
        setMessage("Enter a finite nonzero normal in a common Cartesian length unit."); return;
      }
      change({ normal: [n[0]!, n[1]!, n[2]!], origin }); setMessage("");
    }}>Slice through current probe or slice intersection</button>
    {view.obliquePlane && <><p>Origin ({view.obliquePlane.origin.join(", ")}) {document.source.axes[0].unit}
      · normal ({view.obliquePlane.normal.join(", ")}). Click the colored plane to probe.</p>
      <button type="button" onClick={() => change()}>Hide oblique slice</button></>}
    {message && <p role="alert">{message}</p>}</details>;
}
