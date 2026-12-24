import { StudyAction } from "../studies/StudyStrip";
import { useState } from "react";
import { ViewportOperationPanel } from "./GeometryViewportOperationPanel";
export type BoxSize = { width: number; height: number; depth: number };
export function ViewerBoxPanel({
  onCreate,
  onClose,
}: {
  onCreate: (size: BoxSize) => void;
  onClose: () => void;
}) {
  const defaults = { width: "1.6", height: "1.2", depth: "1" };
  const [size, set] = useState(defaults);
  const valid = Object.values(size).every((v) => Number(v) >= 0.1 && Number(v) <= 50);
  const create = () => onCreate({ width: +size.width, height: +size.height, depth: +size.depth });
  return (
    <ViewportOperationPanel
      title="Box study"
      testId="geometry-box-study"
      onClose={onClose}
      onReset={() => set(defaults)}
    >
      <StudyAction index={0} action="Create &amp; split" go={valid ? create : undefined} />
      <p>Set the dimensions. The new box will appear beside the current scene.</p>
      <div className="geometry-viewport-operation-fields">
        {(Object.keys(size) as (keyof BoxSize)[]).map((k) => (
          <label key={k}>
            {k[0].toUpperCase() + k.slice(1)}
            <input
              type="number"
              min=".1"
              max="50"
              step=".1"
              value={size[k]}
              onChange={(e) => set({ ...size, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {valid ? (
        <strong>
          Volume {Number((Number(size.width) * Number(size.height) * Number(size.depth)).toPrecision(7))} u³
        </strong>
      ) : (
        <span role="alert">Use dimensions between 0.1 and 50.</span>
      )}
      <div className="geometry-viewport-operation-actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button data-primary="true" type="button" disabled={!valid} onClick={create}>
          Create &amp; split →
        </button>
      </div>
    </ViewportOperationPanel>
  );
}
