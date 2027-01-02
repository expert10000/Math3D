import { useEffect, useRef, useState } from "react";
import type { DocumentIdentity, Math3DProject, VectorField3DDocument, VerifiedVectorFieldTransfer } from "@math3d/core";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import type { calculateFieldEnsemble } from "./fieldEnsemble";
import type { FieldPointOverlay } from "./FieldFtleMap";
import { runScientificReduction } from "./runFieldTimeline";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";

type Report = ReturnType<typeof calculateFieldEnsemble>;
export function FieldEnsembleControls({ project, document, axis, coordinate, savedRuns, saveRuns, onPick, onShow3d }: {
  project: Math3DProject; document: VectorField3DDocument; axis: 0 | 1 | 2; coordinate: number;
  savedRuns: readonly DocumentIdentity[]; saveRuns: (pins: readonly DocumentIdentity[]) => void;
  onPick: (point: FieldPointOverlay["position"]) => void;
  onShow3d: (points: readonly FieldPointOverlay[]) => void;
}) {
  const [delivery, setDelivery] = useState<{ key: string; report: Report }>();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const job = useRef<AbortController | null>(null);
  const choices = project.workspace.entries.flatMap(entry =>
    entry.checkpoint.format === "math3d.vector-field3d-document" && entry.expected.id !== document.identity.id ?
      [entry.checkpoint] : []);
  const matches = (pin: DocumentIdentity, choice: VectorField3DDocument) =>
    choice.identity.id === pin.id && choice.identity.revision === pin.revision &&
    choice.identity.structuralHash === pin.structuralHash;
  const runs = [document, ...savedRuns.flatMap(pin => choices.filter(choice => matches(pin, choice)))];
  const key = JSON.stringify([project.identity, runs.map(d => d.identity), axis, coordinate]);
  const report = delivery?.key === key ? delivery.report : null;
  useEffect(() => {
    const clear = () => { job.current?.abort(); setDelivery(undefined); setBusy(false); onShow3d([]); };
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
          transfers.set(source.identity.id, await loadVerifiedVectorFieldTransfer(source, undefined, { project }));
        controller.signal.throwIfAborted();
      }
      const computed = await runScientificReduction<Report>({ ensemble: [runs, transfers, axis, coordinate] }, controller.signal);
      if (!controller.signal.aborted) setDelivery({ key, report: computed });
    } catch (cause) { if (!controller.signal.aborted) setError(String(cause)); }
    finally { if (job.current === controller) setBusy(false); }
  };
  const maxSpread = report ? Math.max(...report.rows.map(r => r.statistics?.standardDeviation ?? 0)) : 0;
  const color = (value: number | undefined) => value === undefined ? "#8794a2" :
    `hsl(${210 - (maxSpread ? value / maxSpread * 177 : 0)}, 72%, 56%)`;
  return <details className="fex-analysis"><summary>Multi-run dashboard</summary>
    <p>Reference {document.metadata.title}. Choose up to seven saved runs on the same physical grid.
      The map measures between-run speed spread at the selected slice.</p>
    <fieldset><legend>Comparison runs</legend>{choices.map(choice => {
      const id = choice.identity.id, checked = savedRuns.some(pin => matches(pin, choice));
      const rest = savedRuns.filter(pin => pin.id !== id);
      return <label key={id}><input type="checkbox" checked={checked} disabled={!checked && rest.length >= 7}
        onChange={event => saveRuns(event.target.checked ? [...rest, choice.identity] : rest)} />
        {choice.metadata.title}</label>;
    })}</fieldset>
    {savedRuns.some(pin => !choices.some(choice => matches(pin, choice))) &&
      <button type="button" onClick={() => saveRuns(savedRuns.filter(pin => choices.some(choice => matches(pin, choice))))}>
        Remove changed or unavailable runs</button>}
    <button type="button" disabled={busy || runs.length < 2 || runs.length !== savedRuns.length + 1}
      onClick={() => void run()}>Compare ensemble</button>
    {busy && <button type="button" onClick={() => { job.current?.abort(); setBusy(false); }}>Cancel comparison</button>}
    {error && <p role="alert">{error}</p>}
    {report && <><p role="status">{report.valid}/{report.sampled} complete samples. Standard deviation is empirical spread.</p>
      <table><caption>RMS vector difference from reference ({report.unit})</caption><tbody>
        {report.runs.map(run => <tr key={run.identity.id}><th>{run.title}</th>
          <td>{run.rmsVectorDifferenceFromFirst?.toPrecision(5) ?? "Unavailable"}</td></tr>)}</tbody></table>
      <div className="fex-scientific-map" role="group" aria-label="Ensemble spread samples"
        style={{ gridTemplateColumns: `repeat(${report.shape[0]}, minmax(0, 1fr))` }}>
        {report.rows.map((row, i) => <button key={i} type="button" disabled={!row.statistics}
          aria-label={`Sample ${row.position.join(", ")} · mean ${row.statistics?.mean ?? "unavailable"} · standard deviation ${row.statistics?.standardDeviation ?? "unavailable"} ${report.unit}`}
          style={{ backgroundColor: color(row.statistics?.standardDeviation), minHeight: 18 }}
          onClick={() => onPick(row.position)} />)}
      </div>
      <button type="button" onClick={() => onShow3d(report.rows.flatMap(row => row.statistics ?
        [{ position: row.position, color: color(row.statistics.standardDeviation) }] : []))}>Show ensemble spread in 3D</button>
      <button type="button" onClick={() => onShow3d([])}>Hide ensemble spread</button>
      <button type="button" onClick={() => downloadGraph2DResultJson("field-ensemble.json", report)}>Export ensemble report</button>
    </>}
  </details>;
}
