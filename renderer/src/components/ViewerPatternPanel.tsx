import { ViewportOperationPanel } from "./GeometryViewportOperationPanel";
import { defaultPattern, type Pattern, type ViewerResult } from "../geometry/viewerPattern";
export function StudyNumber({
  label,
  value,
  onChange,
  step = 0.1,
  min = 0.01,
  max = 1000,
}: {
  label: string;
  value: number;
  onChange: (x: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
    </label>
  );
}
export type PlanActions = {
  result: ViewerResult;
  onApply: () => void;
  onFit: () => void;
  onClose: () => void;
};
export function ViewerPatternPanel({
  value: p,
  onChange,
  result,
  onApply,
  onFit,
  onClose,
}: PlanActions & { value: Pattern; onChange: (v: Pattern) => void }) {
  const set = (v: Partial<Pattern>) => onChange({ ...p, ...v }),
    ring = p.layout === "ring",
    grid = p.layout === "grid";
  return (
    <ViewportOperationPanel
      testId="geometry-pattern-panel"
      title="Pattern"
      onClose={onClose}
      onReset={() => onChange(defaultPattern)}
    >
      <label>
        Layout
        <select value={p.layout} onChange={(e) => set({ layout: e.target.value as Pattern["layout"] })}>
          <option value="duplicate">Duplicate</option>
          <option value="line">Line · X</option>
          <option value="grid">Grid · XZ</option>
          <option value="ring">Ring · Y</option>
          <option value="reflection">Reflect · YZ</option>
        </select>
      </label>
      <div className="geometry-viewport-operation-fields">
        {(grid || ring || p.layout === "line") && (
          <StudyNumber
            label={grid ? "Columns" : "Total bodies"}
            value={p.count}
            min={2}
            max={36}
            step={1}
            onChange={(count) => set({ count })}
          />
        )}
        {grid && (
          <StudyNumber
            label="Rows"
            value={p.rows}
            min={1}
            max={18}
            step={1}
            onChange={(rows) => set({ rows })}
          />
        )}
        {ring ? (
          <StudyNumber label="Radius" value={p.radius} onChange={(radius) => set({ radius })} />
        ) : (
          <StudyNumber label="Center spacing" value={p.pitch} onChange={(pitch) => set({ pitch })} />
        )}
      </div>
      {ring && (
        <label>
          <input type="checkbox" checked={p.rotate} onChange={(e) => set({ rotate: e.target.checked })} />{" "}
          Rotate with ring
        </label>
      )}
      {"error" in result ? (
        <span role="alert">{result.error}</span>
      ) : (
        <>
          <strong>{result.description}</strong>
          <span>Copies remain editable. Overlap is allowed.</span>
        </>
      )}
      <div className="geometry-viewport-operation-actions">
        <button onClick={onFit} disabled={"error" in result}>
          Fit preview
        </button>
        <button onClick={onClose}>Cancel</button>
        <button data-primary="true" disabled={"error" in result} onClick={onApply}>
          Apply pattern
        </button>
      </div>
    </ViewportOperationPanel>
  );
}
