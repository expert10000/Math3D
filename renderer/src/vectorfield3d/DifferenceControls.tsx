import { FieldDecimalInput } from "./FieldDecimalInput";
import type { ReactNode } from "react";
import type { FieldErrorPolicy } from "@math3d/core";
import type { analyzeDifference } from "./fieldDifferenceAnalysis";

const formatter = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5, useGrouping: false });
const fmt = (n: number) => formatter.format(n);
export function DifferenceControls({ analysis, policy, onChange, children, disabled, overlap, onSample }: {
  overlap?: boolean;
  onSample?: (index: number) => void;
  analysis: ReturnType<typeof analyzeDifference>; policy: FieldErrorPolicy;
  onChange: (p: FieldErrorPolicy) => void; children: ReactNode; disabled: boolean;
}) {
  const { summary: s, unit, missing, mismatch } = analysis;
  return <fieldset className="fex-analysis" disabled={disabled}>
    <legend>Difference analysis · {overlap ? "physical overlap" : "native samples"}</legend>
    <div className="fex-maps">
      <label>Error measure <select value={policy.metric} onChange={e =>
        onChange({ metric: e.target.value as FieldErrorPolicy["metric"], threshold: 0 })}>
        <option value="absolute">Absolute · |selected Δ channel|</option>
        <option value="vector">Vector magnitude · ‖A−B‖</option>
        <option value="relative">Relative · ‖Δ‖ / ‖B‖</option>
        <option value="angular">Angular · angle(A, B)</option>
        <option value="normalized">Normalized · ‖Δ‖ / (‖A‖ + ‖B‖)</option>
      </select></label>
      <label>Threshold ({unit}) <FieldDecimalInput min={0} value={policy.threshold}
        onChange={threshold => onChange({ ...policy, threshold })} /></label>
      {children}
    </div>
    <p>{policy.metric === "absolute" ? "Threshold uses the absolute value of the displayed channel." :
      "Threshold uses full vectors regardless of the displayed channel."} Outlined Δ cells exceed the threshold. Dimmed cells are outside the selection.
      Zero denominators and angles involving a zero vector are undefined.</p>
    <p role="status" data-testid="fex-statistics">{mismatch ? "Rectangle belongs to another plane. Clear it or return to its slice." :
      s ? `Valid ${s.count} · min ${fmt(s.min)} · max ${fmt(s.max)} · mean ${fmt(s.mean)} · RMS ${fmt(s.rms)} ${unit} · above ${s.exceed}/${s.count} (${fmt(100 * s.exceed / s.count)}%)` :
      "No valid samples."} · undefined {missing}</p>
    {s && <details><summary>Histogram and threshold sensitivity</summary>
      <div className="fex-distribution">
        <table><caption>Error histogram ({unit})</caption>
          <thead><tr><th>Interval</th><th>Samples</th></tr></thead>
          <tbody>{s.bins.map((n, i) => {
            const edge = (j: number) => fmt(s.min + (s.max - s.min) * (j / s.bins.length));
            const sample = analysis.cells.findIndex(cell => cell?.error != null && (s.max === s.min ? 0 :
              Math.min(s.bins.length - 1, Math.floor((cell.error - s.min) / (s.max - s.min) * s.bins.length))) === i);
            return <tr key={i}><td>[{edge(i)}, {edge(i + 1)}{i === s.bins.length - 1 ? "]" : ")"}</td>
              <td><meter min={0} max={s.count} value={n} /> {n}{" "}
                {n > 0 && onSample && <button type="button" onClick={() => onSample(sample)}>
                  Inspect first sample</button>}</td></tr>;
          })}</tbody></table>
        <table><caption>Threshold sensitivity</caption>
          <thead><tr><th>Set threshold ({unit})</th><th>Above</th></tr></thead>
          <tbody>{s.sweep.map(row => <tr key={row.threshold}><td>
            <button type="button" onClick={() => onChange({ ...policy, threshold: row.threshold })}>
              {fmt(row.threshold)}</button></td><td>{row.count}</td></tr>)}</tbody></table>
      </div>
    </details>}
  </fieldset>;
}
