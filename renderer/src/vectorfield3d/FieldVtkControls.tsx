import { useState } from "react";
import type { Math3DProject, VectorField3DDocument } from "@math3d/core";
import { exportLegacyVtkField, importLegacyVtkField } from "./fieldVtk";
import { loadVerifiedVectorFieldTransfer } from "./loadVerifiedVectorFieldTransfer";

export function saveFieldBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FieldVtkControls({ document, project }: { document: VectorField3DDocument; project?: Math3DProject | null }) {
  const [unit, setUnit] = useState<"m" | "cm" | "mm">("m");
  const [message, setMessage] = useState("");
  return <details className="fex-analysis"><summary>VTK exchange</summary>
    <p>Legacy ASCII STRUCTURED_POINTS with one point velocity array. Convert to a portable Project and open it through Projects.</p>
    <label>VTK length unit <select value={unit} onChange={event => setUnit(event.target.value as typeof unit)}>
      <option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option></select></label>
    <label>Convert VTK to Project <input type="file" accept=".vtk" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) { setMessage("The file exceeds the 4 MiB limit."); return; }
      void file.arrayBuffer().then(buffer => {
        const result = importLegacyVtkField(new Uint8Array(buffer), unit);
        saveFieldBlob("vtk-field.math3d.project.json", new Blob([result.serialized], { type: "application/json" }));
        setMessage(`Portable Project generated from source SHA-256 ${result.sourceHash}.`);
      }).catch(error => setMessage(String(error)));
    }} /></label>
    <button type="button" disabled={document.source.field.kind !== "scientific-bundle"} onClick={() => {
      void loadVerifiedVectorFieldTransfer(document, undefined, project ? { project } : undefined).then(transfer => {
        const vtk = exportLegacyVtkField(document, transfer);
        saveFieldBlob("math3d-field.vtk", new Blob([vtk], { type: "text/plain" }));
        setMessage("Native sample lattice exported.");
      }).catch(error => setMessage(String(error)));
    }}>Export native VTK lattice</button>
    {message && <p role="status">{message}</p>}
  </details>;
}
