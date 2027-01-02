import { useEffect, useRef, useState } from "react";
import type { DocumentIdentity, Math3DProject, VectorField3DDocument, VerifiedVectorFieldTransfer } from "@math3d/core";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import type { calculateFieldEnsemble } from "./fieldEnsemble";
import type { FieldPointOverlay } from "./FieldFtleMap";
import { runScientificReduction } from "./runFieldTimeline";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";
import { saveFieldBlob } from "./FieldVtkControls";

type Report = ReturnType<typeof calculateFieldEnsemble>;
export function FieldEnsembleControls({ project, document, axis, coordinate, savedRuns, saveRuns, onPick, onShow3d }: {
  project: Math3DProject; document: VectorField3DDocument; axis: 0 | 1 | 2; coordinate: number;
  savedRuns: readonly DocumentIdentity[]; saveRuns: (pins: readonly DocumentIdentity[]) => void;
  onPick: (point: FieldPointOverlay["position"]) => void;
  onShow3d: (points: readonly FieldPointOverlay[]) => void;
}) {
  const [delivery, setDelivery] = useState<{ key: string; report: Report }>();
  const [reference, setReference] = useState("");
  const [metric, setMetric] = useState<"standardDeviation" | "mean" | "variance" | "iqr" | "coverage">("standardDeviation");
  const [picked, setPicked] = useState<number>();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const job = useRef<AbortController | null>(null);
  const choices = project.workspace.entries.flatMap(entry =>
    entry.checkpoint.format === "math3d.vector-field3d-document" && entry.expected.id !== document.identity.id ?
      [entry.checkpoint] : []);
  const matches = (pin: DocumentIdentity, choice: VectorField3DDocument) =>
    choice.identity.id === pin.id && choice.identity.revision === pin.revision &&
    choice.identity.structuralHash === pin.structuralHash;
  const selected = [document, ...savedRuns.flatMap(pin => choices.filter(choice => matches(pin, choice)))];
  const base = selected.find(d => d.identity.id === reference) ?? document;
  const runs = [base, ...selected.filter(d => d.identity.id !== base.identity.id)];
  const key = JSON.stringify([project.identity, runs.map(d => d.identity), axis, coordinate]);
  const report = delivery?.key === key ? delivery.report : null;
  useEffect(() => {
    const clear = () => { job.current?.abort(); setDelivery(undefined); setBusy(false); setPicked(undefined); onShow3d([]); };
    clear();
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, clear);
    return () => { job.current?.abort(); window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, clear); };
  }, [key]);
  const run = async () => {
    job.current?.abort(); const controller = new AbortController(); job.current = controller;
    setBusy(true); setError(""); setDelivery(undefined);
    try {
      const transfers = new Map<string, VerifiedVectorFieldTransfer>();
      for (const source of runs) {
        if (source.source.field.kind === "scientific-bundle")
          transfers.set(source.identity.id, await loadVerifiedVectorFieldTransfer(source, undefined, { project }, controller.signal));
        controller.signal.throwIfAborted();
      }
      const computed = await runScientificReduction<Report>({ ensemble: [runs, transfers, axis, coordinate] }, controller.signal);
      if (!controller.signal.aborted) setDelivery({ key, report: computed });
    } catch (cause) { if (!controller.signal.aborted) setError(String(cause)); }
    finally { if (job.current === controller) setBusy(false); }
  };
  const valueAt = ({ available }: Report["rows"][number]) => {
    if (metric === "coverage") return available?.count ?? 0;
    if (!available) return null;
    return metric === "iqr" ? available.q75 - available.q25 : available[metric];
  };
  const maxSpread = report ? Math.max(...report.rows.map(r => valueAt(r) ?? 0)) : 0;
  const color = (value: number | null) => value === null ? "#8794a2" :
    `hsl(${210 - (maxSpread ? value / maxSpread * 177 : 0)}, 72%, 56%)`;
  const row = report && picked !== undefined ? report.rows[picked] : null;
  const exportCsv = () => {
    if (!report) return;
    const columns = ["x","y","z","count","mean","variance","sd","q25","median","q75",
      ...report.runs.map(run => run.identity.id)];
    const csv = [columns.join(","), ...report.rows.map(({ position, available, values }) =>
      [...position, available?.count ?? 0, available?.mean, available?.variance, available?.standardDeviation,
        available?.q25, available?.median, available?.q75, ...values].join(","))].join("\r\n");
    saveFieldBlob("field-ensemble-samples.csv", new Blob([csv], { type: "text/csv" }));
    downloadGraph2DResultJson("field-ensemble.json", report);
  };
  return <details className="fex-analysis"><summary>Multi-run dashboard</summary>
    <p>Reference {base.metadata.title}. Choose up to seven saved runs on the same physical grid.
      The map measures between-run speed spread at the selected slice.</p>
    <fieldset><legend>Comparison runs</legend>{choices.map(choice => {
      const id = choice.identity.id, checked = savedRuns.some(pin => matches(pin, choice));
      const rest = savedRuns.filter(pin => pin.id !== id);
      return <label key={id}><input type="checkbox" checked={checked} disabled={!checked && rest.length >= 7}
        onChange={event => saveRuns(event.target.checked ? [...rest, choice.identity] : rest)} />
        {choice.metadata.title}</label>;
    })}</fieldset>
    <label>Ensemble reference <select value={base.identity.id} onChange={event => setReference(event.target.value)}>
      {selected.map(d => <option key={d.identity.id} value={d.identity.id}>{d.metadata.title}</option>)}</select></label>
    {savedRuns.some(pin => !choices.some(choice => matches(pin, choice))) &&
      <button type="button" onClick={() => saveRuns(savedRuns.filter(pin => choices.some(choice => matches(pin, choice))))}>
        Remove changed or unavailable runs</button>}
    <button type="button" disabled={busy || runs.length < 2 || runs.length !== savedRuns.length + 1}
      onClick={() => void run()}>Compare ensemble</button>
    {busy && <button type="button" onClick={() => { job.current?.abort(); setBusy(false); }}>Cancel comparison</button>}
    {error && <p role="alert">{error}</p>}
    {report && <><p role="status">{report.valid}/{report.sampled} complete samples. Gray marks undefined statistics.
      Spread describes the supplied runs. Quantiles interpolate adjacent sorted ranks.</p>
      <table><caption>RMS vector difference from reference ({report.unit})</caption><tbody>
        {[...report.runs].sort((a, b) => (a.rmsVectorDifferenceFromFirst ?? Infinity) -
          (b.rmsVectorDifferenceFromFirst ?? Infinity)).map(run => <tr key={run.identity.id}><th>{run.title}</th>
          <td>{run.rmsVectorDifferenceFromFirst?.toPrecision(5) ?? "Unavailable"}</td>
          <td>{run.paired}/{report.sampled} pairs</td></tr>)}</tbody></table>
      <label>Ensemble map measure <select value={metric} onChange={event => setMetric(event.target.value as typeof metric)}>
        <option value="standardDeviation">Sample standard deviation</option><option value="mean">Mean speed</option>
        <option value="variance">Sample variance</option><option value="iqr">Interquartile range</option>
        <option value="coverage">Contributing runs</option></select></label>
      <div className="fex-scientific-map" role="group" aria-label="Ensemble spread samples"
        style={{ gridTemplateColumns: `repeat(${report.shape[0]}, minmax(0, 1fr))` }}>
        {report.rows.map((sample, i) => <button key={i} type="button" aria-pressed={i === picked}
          aria-label={`Sample ${sample.position.join(", ")} · ${sample.available?.count ?? 0} runs`}
          style={{ backgroundColor: color(valueAt(sample)), minHeight: 18 }}
          onClick={() => { setPicked(i); onPick(sample.position); }} />)}
      </div>
      {row && <section aria-label="Run distribution at selected point"><p>{row.position.join(", ")} · {
        row.available?.count ?? 0}/{report.runs.length} contributing runs.</p>
        {row.available && <p>Quartiles {row.available.q25.toPrecision(4)} · {row.available.median.toPrecision(4)} · {
          row.available.q75.toPrecision(4)} {report.unit}.</p>}
        <ul>{report.runs.map((run, i) => <li key={run.identity.id}>{run.title}: {
          row.values[i]?.toPrecision(5) ?? "missing"} {report.unit}
          {row.values[i] != null && <meter min={0} max={Math.max(1e-12, row.available?.max ?? 0)}
            value={row.values[i]!} aria-label={run.title + " speed"} />}</li>)}</ul></section>}
      <button type="button" onClick={() => onShow3d(report.rows.flatMap(sample => valueAt(sample) !== null ?
        [{ position: sample.position, color: color(valueAt(sample)) }] : []))}>Show ensemble spread in 3D</button>
      <button type="button" onClick={() => onShow3d([])}>Hide ensemble spread</button>
      <button type="button" onClick={() => downloadGraph2DResultJson("field-ensemble.json", report)}>Export ensemble report</button>
      <button type="button" onClick={exportCsv}>Export samples CSV and provenance</button>
    </>}
  </details>;
}
