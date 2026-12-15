import { useId } from "react";

type Parameter = {
  key: string;
  value: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: readonly { value: string; label: string }[];
};

export function GeometryPlacementToolbar<Target extends string>({
  name, parameters, presets, presetId, target, targets, position, previewDetails, constructionReference, message, hasTarget, canConfirm,
  onParameter, onPreset, onTarget, onConfirm, onCancel, onCreateAtOrigin,
}: {
  name: string;
  parameters: Parameter[];
  presets: readonly { id: string; label: string }[];
  presetId: string;
  target: Target;
  targets: readonly { id: Target; label: string }[];
  position: string | null;
  previewDetails?: string | null;
  constructionReference?: string | null;
  message: string;
  hasTarget: boolean;
  canConfirm: boolean;
  onParameter: (key: string, value: Parameter["value"]) => void;
  onPreset: (id: string) => void;
  onTarget: (target: Target) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onCreateAtOrigin: () => void;
}) {
  const headingId = useId();
  return (
    <section className="geometry-placement-toolbar" data-testid="geometry-placement-toolbar" aria-labelledby={headingId}>
      <header>
        <strong id={headingId}>Place {name} <span className="geometry-draft-badge">Preview</span></strong>
        <button type="button" onClick={onCancel} title="Esc">Cancel</button>
      </header>
      <div className="geometry-placement-options">
        <label>
          Snap to
          <select value={target} onChange={(event) => onTarget(event.target.value as Target)}>
            {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {presets.length > 0 && (
          <label>
            Preset
            <select value={presetId} onChange={(event) => onPreset(event.target.value)}>
              <option value="">Default</option>
              {presets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        )}
      </div>
      {parameters.length > 0 && (
        <details open>
          <summary>Parameters</summary>
          <div className="geometry-placement-parameters">
            {parameters.map(({ key, value, min, max, step, options }) => (
              <label key={`${presetId}:${key}`}>
                <span>{key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}</span>
                {options?.length ? (
                  <select value={String(value)} onChange={(event) => onParameter(key, event.target.value)}>
                    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                ) : typeof value === "boolean" ? (
                  <input type="checkbox" checked={value} onChange={(event) => onParameter(key, event.target.checked)} />
                ) : typeof value === "number" ? (
                  <input
                    type="number" step={step ?? "any"} min={min} max={max} defaultValue={value}
                    onChange={(event) => {
                      const number = event.target.valueAsNumber;
                      if (Number.isFinite(number)) onParameter(key, Math.max(min ?? -Infinity, Math.min(max ?? Infinity, number)));
                    }}
                    onBlur={(event) => { event.currentTarget.value = String(value); }}
                  />
                ) : (
                  <input type="text" value={value} onChange={(event) => onParameter(key, event.target.value)} />
                )}
              </label>
            ))}
          </div>
        </details>
      )}
      <div className="geometry-placement-status" data-testid="geometry-placement-status">
        <span aria-live="polite">
          {message || (position ? `${hasTarget ? "Target" : "Preview centre"} ${position}` : "Click the scene to set a position.")}
        </span>
        {constructionReference && <small>{constructionReference}</small>}
        {previewDetails && <small data-testid="geometry-draft-plane-relation">{previewDetails}</small>}
        <small>Shift constrains free or grid placement · Ctrl toggles snapping</small>
      </div>
      <footer>
        <button type="button" onClick={onCreateAtOrigin} data-testid="geometry-add-object">Create at origin</button>
        <button type="button" onClick={onConfirm} disabled={!canConfirm} className="geometry-placement-confirm" title="Enter">
          Confirm placement
        </button>
      </footer>
    </section>
  );
}
