import { useState } from "react";
import type { SectionSide, SectionVolumeResult } from "../geometry/sectionVolumes";

export type SectionView = "whole" | SectionSide;

export function GeometrySectionVolumeTarget({ onFind }: { onFind: (percent: number) => string | null }) {
  const [target, setTarget] = useState("50");
  const [error, setError] = useState<string | null>(null);
  return <form noValidate onSubmit={event => {
    event.preventDefault();
    setError(onFind(Number(target)));
  }} style={{ display: "grid", gap: 4 }}>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 6 }}>
      <label style={{ display: "grid", gap: 4 }}>
        Positive-side volume target (%)
        <input data-testid="geometry-section-volume-target" type="number" step="any" min={0} max={100} value={target} onChange={event => {
          setTarget(event.currentTarget.value);
          setError(null);
        }} />
      </label>
      <button type="submit">Find offset</button>
    </div>
    {error && <div role="alert" data-testid="geometry-section-target-error">{error}</div>}
  </form>;
}

export function GeometrySectionVolumeControls({ result, view, onMeasure, onView, onCreate }: {
  result: SectionVolumeResult | null;
  view: SectionView;
  onMeasure: () => void;
  onView: (view: SectionView) => void;
  onCreate: (side: SectionSide) => void;
}) {
  if (!result) return <div><button type="button" onClick={onMeasure}>Measure both sides</button></div>;
  if ("reason" in result) return <p role="status" data-testid="geometry-section-volume-unavailable">{result.reason}</p>;

  return <div>
    <dl aria-label="Section side volumes" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "2px 8px" }}>
      <dt>Positive side</dt><dd data-testid="geometry-section-positive-volume">{result.volume.positive.toPrecision(7)}</dd>
      <dt>Negative side</dt><dd data-testid="geometry-section-negative-volume">{result.volume.negative.toPrecision(7)}</dd>
      <dt>Positive share</dt><dd data-testid="geometry-section-positive-share">
        {(100 * result.volume.positive / (result.volume.positive + result.volume.negative)).toFixed(4)}%
      </dd>
    </dl>
    <p>Display mesh volumes in cubic scene units. Positive follows the plane normal.</p>
    <label>Section view{" "}
      <select aria-label="Section view" value={view} onChange={event => onView(event.currentTarget.value as SectionView)}>
        <option value="whole">Whole object</option>
        <option value="positive">Positive side only</option>
        <option value="negative">Negative side only</option>
      </select>
    </label>
    {view !== "whole" && <>
      <p>Cutaway of the selected object. Choose Whole object to pick its vertices, edges or faces.</p>
      <button type="button" onClick={() => onCreate(view)}>Create mesh from this side</button>
    </>}
  </div>;
}
