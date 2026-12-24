import { StudyAction } from "../studies/StudyStrip";
import { useEffect, useState } from "react";
import { defaultSleeve, sleevePlan, type Sleeve, type SleeveResult } from "../geometry/sleeveStudy";
import { displayValue as fmt } from "../geometry/viewerMeasurements";
import { StudyNumber, type PlanActions } from "./ViewerPatternPanel";
import { ViewportOperationPanel } from "./GeometryViewportOperationPanel";
const key = "math3d.geometry.sleeve.v1";
type RecordV1 = { name: string; value: Sleeve; stage: number; area: number; volume: number };
const read = (): RecordV1[] => {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(data)
      ? data
          .slice(0, 12)
          .filter(
            (r) =>
              r &&
              typeof r.name === "string" &&
              r.name.length <= 48 &&
              [0, 1, 2].includes(r.stage) &&
              r.value &&
              Number.isFinite(r.area) &&
              Number.isFinite(r.volume),
          )
      : [];
  } catch {
    return [];
  }
};
export function SleeveStudyPanel({
  value,
  onChange,
  result,
  onApply,
  onFit,
  onClose,
  stage,
  onStage,
}: Omit<PlanActions, "result"> & {
  value: Sleeve;
  onChange: (v: Sleeve) => void;
  stage: number;
  onStage: (n: number) => void;
  result: SleeveResult;
}) {
  const set = (v: Partial<Sleeve>) => onChange({ ...value, ...v });
  const [bank, store] = useState(read),
    [name, rename] = useState(""),
    [status, notify] = useState("");
  const next = stage === 2 ? onApply : () => onStage(stage + 1);
  const nextLabel = ["Arrange ring", "Review", "Apply study"][stage];
  const valid = !("error" in result);
  useEffect(() => {
    if (valid) onFit();
  }, [stage]);
  const save = () => {
    if (!valid || !name.trim()) return;
    const entry = { name: name.trim(), stage, value, area: result.area, volume: result.volume };
    const next = [entry, ...bank.filter((v) => v.name !== entry.name)].slice(0, 12);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      store(next);
      notify("Saved " + entry.name);
    } catch {
      notify("Browser storage unavailable.");
    }
  };
  function restore(r: RecordV1) {
    const built = sleevePlan(r.stage ? r.value : { ...r.value, count: 1 }, 0);
    if ("error" in built || built.area !== r.area || built.volume !== r.volume) {
      notify("Checkpoint does not match the rebuilt mesh.");
      return;
    }
    onChange(r.value);
    onStage(r.stage);
    notify("Replayed " + r.name);
  }
  return (
    <ViewportOperationPanel
      title="Sleeve study"
      testId="geometry-sleeve-panel"
      onClose={onClose}
      onReset={() => {
        onStage(0);
        onChange(defaultSleeve);
      }}
    >
      <StudyAction index={stage} action={nextLabel} go={valid ? next : undefined} />
      <strong>{["1 · Extrude a profile", "2 · Arrange a ring", "3 · Review the group"][stage]}</strong>
      {stage === 0 && (
        <>
          <div className="geometry-viewport-operation-actions">
            <button onClick={() => onChange(defaultSleeve)}>Hexagonal sleeve</button>
            <button
              onClick={() =>
                onChange({
                  ...defaultSleeve,
                  section: "cup",
                  sides: 4,
                  apothem: 1,
                  height: 3,
                  wall: 0.25,
                  radius: 4,
                })
              }
            >
              Square cup
            </button>
          </div>
          <label>
            Section
            <select
              value={value.section}
              onChange={(e) => set({ section: e.target.value as Sleeve["section"] })}
            >
              <option value="sleeve">Through bore</option>
              <option value="cup">Cup with floor</option>
              <option value="solid">Solid</option>
            </select>
          </label>
          <div className="geometry-viewport-operation-fields">
            <StudyNumber
              label="Sides"
              value={value.sides}
              min={3}
              max={96}
              step={1}
              onChange={(sides) => set({ sides })}
            />
            <StudyNumber
              label="Profile apothem"
              value={value.apothem}
              onChange={(apothem) => set({ apothem })}
            />
            <StudyNumber
              label="Face offset"
              min={-50}
              value={value.offset}
              onChange={(offset) => set({ offset })}
            />
            <StudyNumber label="Height" value={value.height} onChange={(height) => set({ height })} />
            {value.section !== "solid" && (
              <StudyNumber label="Wall" value={value.wall} step={0.01} onChange={(wall) => set({ wall })} />
            )}
          </div>
        </>
      )}
      {stage === 1 && (
        <div className="geometry-viewport-operation-fields">
          <StudyNumber
            label="Body count"
            min={1}
            max={24}
            step={1}
            value={value.count}
            onChange={(count) => set({ count })}
          />
          <StudyNumber label="Ring radius" value={value.radius} onChange={(radius) => set({ radius })} />
        </div>
      )}
      {valid ? (
        <>
          <span>{result.description}</span>
          <strong>
            {fmt(result.area)} u² · {fmt(result.volume)} u³ per body
          </strong>
          {stage > 0 && (
            <span>
              {fmt(360 / value.count)}° pitch · {result.gap !== null && fmt(result.gap) + " u gap · "}
              {fmt(value.count * result.volume)} u³ total
            </span>
          )}
          <details>
            <summary>Check the extrusion</summary>
            <p>
              With k = n tan(π/n), outer and inner apothems a and b, height h and floor f, V = k[a²h − b²(h −
              f)].
            </p>
            <p>Surface area = 2k[ah + b(h − f) + a²]. Subtract 2kb² for an open bore.</p>
            ΔA = {fmt(result.areaError)} u² · ΔV = {fmt(result.volumeError)} u³
          </details>
        </>
      ) : (
        <span role="alert">{result.error}</span>
      )}
      <div className="geometry-viewport-operation-actions">
        {stage > 0 && <button onClick={() => onStage(stage - 1)}>Back</button>}
        <button onClick={onFit} disabled={!valid}>
          Fit preview
        </button>
        {stage === 0 && (
          <button disabled={!valid} onClick={onApply}>
            Apply extrusion
          </button>
        )}
        <button data-primary="true" disabled={!valid} onClick={next}>
          {nextLabel}
        </button>
      </div>
      <details>
        <summary>Local checkpoints ({bank.length})</summary>
        <input
          aria-label="Checkpoint name"
          maxLength={48}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <button disabled={!valid || !name.trim()} onClick={save}>
          Save checkpoint
        </button>
        {bank.map((v) => (
          <div key={v.name}>
            {v.name} <button onClick={() => restore(v)}>Replay</button>
          </div>
        ))}
        <span role="status">{status}</span>
      </details>
      <button onClick={onClose}>Cancel</button>
    </ViewportOperationPanel>
  );
}
