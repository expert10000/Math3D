import { useState } from "react";
import { canonicalJsonStringify, type AnalysisResultEnvelope } from "@math3d/core";
import { createProjectPointMeasurement, PROJECT_POINT_MEASUREMENT,
  type MeasurementPoint, type PointMeasurementKind } from "../projects/projectPointMeasurement";

type Props = {
  points: readonly { id: string; label: string; unavailable: string | null }[];
  resolve: (id: string) => MeasurementPoint;
  results: readonly AnalysisResultEnvelope[];
  onRecord?: (result: AnalysisResultEnvelope) => void;
  onWorkbook?: (result: AnalysisResultEnvelope) => void;
};

const kinds: Readonly<Record<PointMeasurementKind, string>> = {
  distance: "Distance", angle: "Angle at second point", "path-length": "Polyline length", bounds: "Bounding dimensions",
};

export function ProjectPointMeasurements({ points, resolve, results, onRecord, onWorkbook }: Props) {
  const [kind, setKind] = useState<PointMeasurementKind>("distance");
  const [title, setTitle] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const measurements = results.filter(result => result.provenance.operation.type === PROJECT_POINT_MEASUREMENT);
  if (points.length < 2 && !measurements.length) return null;

  const compute = (operation: PointMeasurementKind, name: string, selected: readonly string[]) => {
    const started = performance.now();
    const anchors = selected.map(resolve);
    return createProjectPointMeasurement(operation, name, anchors, performance.now() - started);
  };
  const verify = (record: AnalysisResultEnvelope): boolean => {
    try {
      const { kind: operation, title: name, selectedPointIds } = record.provenance.operation.parameters;
      if (typeof operation !== "string" || !Object.hasOwn(kinds, operation) || typeof name !== "string" ||
          !Array.isArray(selectedPointIds) || !selectedPointIds.every(id => typeof id === "string"))
        throw Error("The recorded point measurement has unsupported inputs.");
      const rerun = compute(operation as PointMeasurementKind, name, selectedPointIds);
      if (rerun.resultId !== record.resultId || canonicalJsonStringify(rerun.summary) !== canonicalJsonStringify(record.summary))
        throw Error("The recorded anchors or measurement changed.");
      setStatus("The current source reproduces this measurement.");
      return true;
    } catch (error) { setStatus((error as Error).message); return false; }
  };

  return <details>
    <summary>Point measurements</summary>
    {onRecord && points.length >= 2 && <>
      <label>Method <select value={kind} onChange={(event) => setKind(event.target.value as PointMeasurementKind)}>
        {Object.entries(kinds).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <label>Measurement name <input value={title} maxLength={80}
        onChange={(event) => setTitle(event.target.value)} /></label>
      <div role="group" aria-label="Ordered measurement points">
        {points.map(point => <label key={point.id} title={point.unavailable ?? undefined}>
          <input type="checkbox" checked={ids.includes(point.id)} disabled={!!point.unavailable || !ids.includes(point.id) && ids.length === 8}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setIds(current => checked ? [...current, point.id] : current.filter(id => id !== point.id));
            }} />
          {ids.includes(point.id) ? `${ids.indexOf(point.id) + 1}. ` : ""}{point.label}
        </label>)}
      </div>
      <button type="button" disabled={!title.trim() || ids.length < 2} onClick={() => {
        try { onRecord(compute(kind, title, ids)); setStatus("Measurement recorded. Save the Project to retain it."); }
        catch (error) { setStatus((error as Error).message); }
      }}>Record measurement</button>
    </>}
    {measurements.map(record => <div key={record.resultId}>
      <strong>{String(record.summary.title)}</strong>
      <span>{` · ${Array.isArray(record.summary.value) ? record.summary.value.join(" × ") : record.summary.value} ${record.summary.unit}`}</span>
      <button type="button" onClick={() => verify(record)}>Recompute from source</button>
      {onWorkbook && <button type="button" onClick={() => { if (verify(record)) onWorkbook(record); }}>Create Workbook report</button>}
    </div>)}
    {status && <p role="status">{status}</p>}
  </details>;
}
