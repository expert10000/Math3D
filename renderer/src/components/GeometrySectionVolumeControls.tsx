import { useState } from "react";
import type { SectionSide, SectionSideMeasurement } from "../geometry/sectionVolumes";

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

export function GeometrySectionSliceControls({ onCreate }: {
  onCreate: (lowerOffset: number, upperOffset: number) => string | null;
}) {
  const [lower, setLower] = useState("");
  const [upper, setUpper] = useState("");
  const [error, setError] = useState<string | null>(null);
  return <form noValidate onSubmit={event => {
    event.preventDefault();
    setError(onCreate(lower.trim() ? Number(lower) : NaN, upper.trim() ? Number(upper) : NaN));
  }}>
    <fieldset style={{ display: "grid", gap: 4 }}>
      <legend>Slice between offsets</legend>
      <span>Offsets follow the current normal from the object’s center of bounds.</span>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 6 }}>
        <label style={{ display: "grid", gap: 4 }}>
          Lower offset
          <input type="number" step="any" value={lower} onChange={event => { setLower(event.currentTarget.value); setError(null); }} />
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          Upper offset
          <input type="number" step="any" value={upper} onChange={event => { setUpper(event.currentTarget.value); setError(null); }} />
        </label>
        <button type="submit">Create mesh between offsets</button>
      </div>
      {error && <div role="alert">{error}</div>}
    </fieldset>
  </form>;
}

export function GeometrySectionVolumeControls({ result, view, onMeasure, onView, onCreate }: {
  result: SectionSideMeasurement | null;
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
    <p>Display mesh volumes in cubic scene units. Positive follows the plane normal. Use Measure section to record the split in the Geometry Report.</p>
    {"componentCount" in result && <p>Volumes combine {result.componentCount} separate solids.</p>}
    {"shell" in result && <>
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
    </>}
  </div>;
}
