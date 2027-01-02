import { useEffect, useRef, useState } from "react";
import type { Math3DProject, VectorField3DDocument } from "@math3d/core";
import { exportLegacyVtkField, type VtkLengthUnit } from "./fieldVtk";
import type { VtkImportRequest, VtkImportResponse } from "./fieldVtkImportWorker";
import { loadVerifiedVectorFieldTransfer } from "./loadVerifiedVectorFieldTransfer";

export function saveFieldBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FieldVtkControls({ document, project }: { document: VectorField3DDocument; project?: Math3DProject | null }) {
  const [unit, setUnit] = useState<VtkLengthUnit>("m");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [times, setTimes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const job = useRef<Worker | null>(null);
  useEffect(() => () => { job.current?.terminate(); job.current = null; }, []);
  const cancel = () => { job.current?.terminate(); job.current = null; setBusy(false); };
  const convert = async () => {
    if (files.length > 4 || files.reduce((total, file) => total + file.size, 0) > 4 * 1024 * 1024) {
      setMessage("Choose up to four files totalling at most 4 MiB."); return;
    }
    if (files.length > 1 && times.some(time => !time.trim() || !Number.isFinite(Number(time)))) {
      setMessage("Enter one finite time in seconds for each VTK file."); return;
    }
    let worker: Worker;
    try { worker = new Worker(new URL("./fieldVtkImportWorker.ts", import.meta.url), { type: "module" }); }
    catch (error) { setMessage(String(error)); return; }
    job.current = worker;
    setBusy(true); setMessage("");
    const finish = (result: VtkImportResponse) => {
      if (job.current !== worker) return;
      cancel();
      if ("error" in result) { setMessage(result.error); return; }
      saveFieldBlob("vtk-field.math3d.project.json", new Blob([result.serialized], { type: "application/json" }));
      setMessage(`Portable Project generated from ${result.hashes.length} VTK file(s). Source SHA-256 ${result.hashes.join(", ")}.`);
    };
    worker.onmessage = ({ data }: MessageEvent<VtkImportResponse>) => finish(data);
    worker.onerror = event => finish({ error: event.message || "VTK import worker failed." });
    try {
      const buffers = await Promise.all(files.map(file => file.arrayBuffer()));
      if (job.current !== worker) return;
      worker.postMessage({ unit, frames: buffers.map((buffer, i) => ({
        time: files.length === 1 ? 0 : Number(times[i]), raw: new Uint8Array(buffer),
      })) } satisfies VtkImportRequest, buffers);
    } catch (error) { finish({ error: String(error) }); }
  };
  return <details className="fex-analysis"><summary>VTK exchange</summary>
    <p>Legacy ASCII STRUCTURED_POINTS and exactly uniform RECTILINEAR_GRID with one point velocity array.
      Open the converted Project through Projects.</p>
    <label>VTK length unit <select value={unit} onChange={event => setUnit(event.target.value as typeof unit)}>
      <option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option></select></label>
    <label>VTK source files <input type="file" accept=".vtk" multiple disabled={busy} onChange={event => {
      const selected = Array.from(event.target.files ?? []);
      setFiles(selected); setTimes(selected.map(() => "")); setMessage("");
    }} /></label>
    {files.length > 1 && files.length <= 4 && files.map((file, i) =>
      <label key={i}>{file.name} frame time (s) <input type="number" step="any" disabled={busy} value={times[i]}
        onChange={event => setTimes(times.map((time, j) => i === j ? event.target.value : time))} /></label>)}
    <button type="button" disabled={busy || !files.length} onClick={() => void convert()}>Convert VTK to Project</button>
    {busy && <button type="button" onClick={() => { cancel(); setMessage("VTK conversion cancelled."); }}>Cancel conversion</button>}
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
