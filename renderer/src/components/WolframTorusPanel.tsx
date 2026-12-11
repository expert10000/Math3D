import katex from "katex";
import type { WolframTorusResult } from "../../../src/shared/wolframTorusContract";

export type WolframTorusRunState =
  | { phase: "idle" | "running" | "cancelling" }
  | { phase: "failed"; message: string }
  | { phase: "complete"; result: WolframTorusResult };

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

export function WolframTorusPanel({ state, available, runtimeMessage, onRun, onCancel, onExplore }: {
  state: WolframTorusRunState;
  available: boolean;
  runtimeMessage: string;
  onRun: () => void;
  onCancel: () => void;
  onExplore: () => void;
}) {
  const busy = state.phase === "running" || state.phase === "cancelling";
  const result = state.phase === "complete" ? state.result : null;
  return <section className="wolfram-torus-panel" aria-labelledby="wolfram-torus-heading" aria-busy={busy}>
    <header>
      <div><h3 id="wolfram-torus-heading">Exact torus curvature</h3>
        <p>{result ? `Wolfram Engine ${result.version} · Local execution` : "Local Wolfram Engine · Exact symbolic derivation"}</p></div>
      <div className="wolfram-torus-actions">
        <button type="button" onClick={onRun} disabled={!available || busy}>{result ? "Run again" : "Run with Wolfram"}</button>
        {busy && <button type="button" onClick={onCancel} disabled={state.phase === "cancelling"}>Cancel</button>}
        {result && <button type="button" onClick={onExplore}>Explore Wolfram curvature</button>}
      </div>
    </header>
    {state.phase === "failed" ? <p role="alert">{state.message}</p> :
      <p role="status">{state.phase === "running" ? "Deriving fundamental forms and sampling curvature…" :
        state.phase === "cancelling" ? "Cancelling the computation…" :
        result ? `Exact formulas returned. Math3D checked all ${result.input.sampleCount} curvature rings against independent reference values.` : runtimeMessage}</p>}
    {result && <dl className="wolfram-torus-formulas" aria-label="Wolfram exact results">
      {formulaRows.map(row => <div key={row.key}><dt>{row.label}</dt>
        <dd><Formula value={result.formulas[row.key]} symbol={row.symbol} /></dd></div>)}
    </dl>}
  </section>;
}

export function WolframTorusChecks({ result }: { result: WolframTorusResult }) {
  return <dl aria-label="Wolfram verification values">
    <div><dt>Outer equator</dt><dd><Formula value={result.checks.outer} symbol="K(0)" /></dd></div>
    <div><dt>Inner equator</dt><dd><Formula value={result.checks.inner} symbol="K(\pi)" /></dd></div>
    <div><dt>Integrated Gaussian curvature</dt><dd><Formula value={result.checks.total} /></dd></div>
  </dl>;
}
