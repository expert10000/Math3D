import { useState } from "react";
import katex from "katex";
import { torusReferenceMeasurements, type WolframTorusResult, type WolframTorusRuntime } from "@math3d/core/wolframTorusContract";
import { exportWolframTorusRecord, type WolframTorusRecord } from "../journeys/runWolframTorus";

export type WolframTorusRunState =
  | { phase: "idle" | "running" | "cancelling" | "cancelled" | "superseded" }
  | { phase: "failed"; message: string };

const formulaRows = [
  { key: "gaussian", label: "Gaussian curvature", symbol: "K" },
  { key: "mean", label: "Mean curvature", symbol: "H" },
  { key: "firstForm", label: "First fundamental form", symbol: "I" },
  { key: "secondForm", label: "Second fundamental form", symbol: "II" },
  { key: "area", label: "Surface area", symbol: "A" },
] as const;

function Formula({ value, symbol }: { value: { inputForm: string; latex: string }; symbol?: string }) {
  try {
    const latex = symbol ? `${symbol} = ${value.latex}` : value.latex;
    return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(latex, {
      displayMode: false, throwOnError: true, trust: false, maxExpand: 100,
    }) }} />;
  } catch {
    return <code>{symbol ? `${symbol} = ` : ""}{value.inputForm}</code>;
  }
}

export function WolframTorusPanel({ state, record, runtime, onRun, onCancel, onExplore, onCheck, onSetup }: {
  state: WolframTorusRunState;
  record: WolframTorusRecord | null;
  runtime: WolframTorusRuntime | null;
  onRun: () => void;
  onCancel: () => void;
  onExplore: () => void;
  onCheck: () => void;
  onSetup?: () => void;
}) {
  const busy = state.phase === "running" || state.phase === "cancelling";
  const result = record?.result;
  return <section className="wolfram-torus-panel" aria-labelledby="wolfram-torus-heading">
    <header>
      <div><h3 id="wolfram-torus-heading">Exact torus curvature</h3>
        <p>{result ? `Wolfram Engine ${result.version} · Local execution` : "Local Wolfram Engine · Exact symbolic derivation"}</p></div>
      <div className="wolfram-torus-actions">
        <button type="button" onClick={onRun} disabled={!runtime?.available || busy}>{result ? "Run again" : "Run with Wolfram"}</button>
        {busy && <button type="button" onClick={onCancel} disabled={state.phase === "cancelling"}>Cancel</button>}
        {result && <button type="button" onClick={onExplore}>Explore Wolfram curvature</button>}
      </div>
    </header>
    {state.phase === "failed" ? <p role="alert">{state.message} {result && "The last verified result is still shown below."}</p> :
      <p role="status">{state.phase === "running" ? "Deriving fundamental forms and sampling curvature…" :
        state.phase === "cancelling" ? "Cancelling the computation…" :
        state.phase === "cancelled" ? `Computation cancelled.${result ? " The last verified result is still shown below." : ""}` :
        state.phase === "superseded" ? "Radii changed. Run Wolfram for the current source revision." :
        result ? `Math3D checked all ${result.input.sampleCount} curvature rings and four aggregate values against analytic references.` :
        runtime?.message ?? "Checking the local Wolfram kernel…"}</p>}
    {onSetup && <div className="wolfram-runtime-actions">
      {result && <span>{runtime?.message ?? "Checking the local Wolfram kernel…"}</span>}
      <button type="button" onClick={onCheck} disabled={!runtime || busy}>Check engine</button>
      {(!runtime?.available || state.phase === "failed") && <button type="button" onClick={onSetup}>Installation and activation</button>}
    </div>}
    {record && busy && <p className="wolfram-run-meta">Showing the last verified result while the new run finishes.</p>}
    {record && !busy && <p className="wolfram-run-meta"><time dateTime={record.completedAt}>{new Date(record.completedAt).toLocaleString()}</time>
      {" · "}{(record.durationMs / 1000).toFixed(2)} s</p>}
    {result && <dl className="wolfram-torus-formulas" aria-busy={busy} aria-label="Wolfram exact results">
      {formulaRows.map(row => <div key={row.key}><dt>{row.label}</dt>
        <dd><Formula value={result.formulas[row.key]} symbol={row.symbol} /></dd></div>)}
    </dl>}
  </section>;
}

export function WolframTorusChecks({ result }: { result: WolframTorusResult }) {
  const reference = torusReferenceMeasurements(result.input);
  const rows = [
    { key: "outer", label: "Outer equator", formula: result.checks.outer },
    { key: "inner", label: "Inner equator", formula: result.checks.inner },
    { key: "total", label: "Integrated Gaussian curvature", formula: result.checks.total },
    { key: "area", label: "Surface area", formula: result.formulas.area },
  ] as const;
  const number = (value: number) => Number(value.toPrecision(10));
  return <div className="wolfram-verification-table">
    <table aria-label="Wolfram verification values">
      <thead><tr><th scope="col">Quantity</th><th scope="col">Wolfram exact</th><th scope="col">Analytic reference</th><th scope="col">Absolute error</th></tr></thead>
      <tbody>{rows.map(({ key, label, formula }) => <tr key={key}>
        <th scope="row">{label}</th><td><Formula value={formula} /></td>
        <td>{number(reference[key])}</td><td>{number(Math.abs(reference[key] - result.measurements[key]))}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export function WolframTorusRecordPanel({ records, current, persisted, projectSnapshot, onCompute }: {
  records: readonly WolframTorusRecord[];
  current: WolframTorusRecord | null;
  persisted: boolean;
  projectSnapshot: boolean;
  onCompute: () => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const record = records.find(entry => entry.runId === selectedId) ?? current ?? records[0];
  return <section className="wolfram-torus-panel" aria-labelledby="wolfram-record-heading">
    <h3 id="wolfram-record-heading">Investigation record</h3>
    {record ? <>
      <p>{projectSnapshot ? "Save as a new Project to keep changes to this investigation." :
        persisted ? "Recent verified source revisions are saved on this device." : "Recent verified runs are available until you close the journey."}</p>
      {records.length > 1 && <label className="torus-record-picker">Verified run
        <select value={record.runId} onChange={event => setSelectedId(event.target.value)}>
          {records.map(entry => <option key={entry.runId} value={entry.runId}>
            Revision {entry.source.revision} · R = {entry.result.input.major}, r = {entry.result.input.minor}
          </option>)}
        </select>
      </label>}
      <p>{record === current ? "Current source" : "Earlier source"} · Revision {record.source.revision} · R = {record.result.input.major}, r = {record.result.input.minor}</p>
      <dl className="wolfram-torus-formulas">
        <div><dt>Engine</dt><dd>Wolfram Engine {record.result.version}</dd></div>
        <div><dt>Completed</dt><dd><time dateTime={record.completedAt}>{new Date(record.completedAt).toLocaleString()}</time></dd></div>
        <div><dt>Run ID</dt><dd><code>{record.runId}</code></dd></div>
        <div><dt>Source fingerprint</dt><dd><code>{record.source.structuralHash}</code></dd></div>
      </dl>
      <div className="wolfram-runtime-actions">
        <button type="button" onClick={() => exportWolframTorusRecord(record, "json")}>Download evidence JSON</button>
        <button type="button" onClick={() => exportWolframTorusRecord(record, "csv")}>Download curvature CSV</button>
      </div>
    </> : <><p>A verified Wolfram run creates an investigation record with exact formulas and curvature samples.</p>
      <button type="button" onClick={onCompute}>Go to Compute</button></>}
  </section>;
}
