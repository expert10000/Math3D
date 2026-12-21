import { RefinementDetails } from "./RefinementDetails";
import { saveVolume } from "../graph2d/volumeArchive";
import { planeDownload } from "../graph2d/PlaneActions";
import { VolumeChart } from "../graph2d/VolumeChart";
import type { ProfileMetric } from "../graph2d/profileMetrics";
import { useState, useRef, useEffect } from "react";
import VolumeWorker from "../workers/sectionVolumeWorker.ts?worker&inline";
import type { AdaptiveVolume, SectionVolume } from "@math3d/core";
import type { PlaneRecipe } from "./PlaneInspector";
function fmt(n: number | null) {
  return n === null ? "unavailable" : Number(n.toPrecision(7)).toString();
}
export type VolumeView = {
  report: SectionVolume | AdaptiveVolume;
  index: number;
  metric: ProfileMetric;
};
export function VolumePanel({
  lockedSource,
  recipe,
  view,
  apply,
  commit,
}: {
  commit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void;
  lockedSource?: string;
  recipe: PlaneRecipe;
  view?: VolumeView;
  apply: (v: VolumeView) => void;
}) {
  const saved = view?.report;
  const prior = saved && "initial" in saved ? saved : undefined;
  const [adaptive, enable] = useState(!!prior);
  const [budget, limit] = useState(prior?.budget ?? 96);
  const [threshold, setThreshold] = useState(prior?.threshold ?? 0.12);
  const [slabs, choose] = useState(prior?.initial.slabs ?? saved?.slabs ?? 32);
  const [error, tell] = useState("");
  const [busy, lock] = useState(false);
  const task = useRef<Worker | null>(null);
  useEffect(
    () => () => {
      task.current?.terminate();
      task.current = null;
    },
    [],
  );
  function cancel() {
    task.current?.terminate();
    task.current = null;
    lock(false);
  }
  function run(file?: File) {
    tell("");
    try {
      const w = new VolumeWorker();
      task.current = w;
      lock(true);
      w.onerror = () => {
        if (task.current === w) {
          cancel();
          tell("Unable to run the volume worker.");
        }
      };
      w.onmessage = ({ data }) => {
        if (task.current !== w) return;
        cancel();
        if (data.error) tell(data.error);
        else if (data.restored) {
          choose(data.restored.report.slabs);
          apply(data.restored);
        } else
          apply({
            metric: "area",
            report: data.report,
            index: Math.floor(data.report.slabs / 2),
          });
      };
      w.postMessage({
        ...recipe,
        slabs,
        file,
        lockedSource,
        refine: adaptive ? { budget, threshold } : undefined,
      });
    } catch (e) {
      cancel();
      tell((e as Error).message);
    }
  }
  const r = view?.report;
  return (
    <details open={view ? true : undefined}>
      <summary>Volume from parallel sections</summary>
      <p>
        Midpoint slabs across the full solid · mesh grid {recipe.side} ×{" "}
        {recipe.side}
      </p>
      <label>
        Slabs{" "}
        <select
          aria-label="Slab count"
          value={slabs}
          onChange={(e) => {
            choose(+e.target.value);
            limit(Math.max(budget, +e.target.value));
          }}
          disabled={busy}
        >
          {[16, 32, 64].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>{" "}
      <label>
        <input
          disabled={busy}
          type="checkbox"
          checked={adaptive}
          onChange={(e) => enable(e.target.checked)}
        />{" "}
        Adaptive refinement
      </label>
      {adaptive && (
        <fieldset disabled={busy}>
          <legend>Refine selected intervals</legend>
          <label>
            Evaluation budget{" "}
            <select
              aria-label="Evaluation budget"
              value={budget}
              onChange={(e) => limit(+e.target.value)}
            >
              {[32, 48, 64, 96, 128]
                .filter((n) => n >= slabs)
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </label>
          <label>
            Area change{" "}
            <select
              aria-label="Area threshold"
              value={threshold}
              onChange={(e) => setThreshold(+e.target.value)}
            >
              {[0.05, 0.12, 0.25, 0.5].map((t) => (
                <option key={t} value={t}>
                  {Math.round(100 * t)}% of sampled peak
                </option>
              ))}
            </select>
          </label>
          <p>
            The first {slabs} measurements form the seed grid. Each split uses
            two more. Changes in path count and holes also trigger refinement.
          </p>
        </fieldset>
      )}
      <button type="button" onClick={busy ? cancel : () => run()}>
        {busy ? "Cancel calculation" : "Estimate volume"}
      </button>
      <label>
        Reopen volume profile{" "}
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) run(f);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {r && (
        <section aria-label="Volume comparison">
          <h4>
            Measured run · {r.slabs} slabs · grid {r.grid}
          </h4>
          {"initial" in r ? (
            <p>
              Adaptive · {r.evaluations} of {r.budget} evaluations · stopped by{" "}
              {r.stop}
            </p>
          ) : (
            <p>Width {fmt(r.width)} · volume in cubic units</p>
          )}
          <table>
            <tbody>
              {(
                [
                  ["Estimate", r.volume],
                  ["Smooth reference", r.reference],
                  ["Absolute error", r.absoluteError],
                  [
                    "initial" in r
                      ? "Seed (" + r.initial.slabs + " slabs)"
                      : "Coarse (" + r.slabs / 2 + " slabs)",
                    r.coarse,
                  ],
                  ["Refinement difference", r.difference],
                ] as const
              ).map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{fmt(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Both estimates use the same mesh. Their difference measures
            sensitivity to the slab count. Mesh error remains.
          </p>
          {r.volume === null && (
            <p>Missing or unresolved sections prevent a volume estimate.</p>
          )}
          {"initial" in r ? (
            <code>{`M3DAdaptiveVolume[${r.source},{${r.normal.join(",")}},{${r.initial.slabs},${r.budget},${r.threshold}}]`}</code>
          ) : (
            <code>
              M3DSectionVolume[{recipe.source},{"{"}
              {recipe.normal.join(",")}
              {"}"},{r.slabs}]
            </code>
          )}
          {r.grid !== 32 && <p>The command uses grid 32.</p>}
          {view && (
            <>
              {!("initial" in r) && (
                <>
                  <VolumeChart commit={commit} view={view} apply={apply} />
                  <button
                    type="button"
                    onClick={() =>
                      planeDownload(
                        "volume-profile.math3d.json",
                        saveVolume(view),
                      )
                    }
                  >
                    Save volume profile
                  </button>
                </>
              )}
              {"initial" in r && (
                <RefinementDetails
                  jump={(index) => apply({ ...view, index })}
                  r={r}
                  index={view.index}
                />
              )}
              <p aria-live="polite">
                Slab {view.index + 1} of {r.slabs} · offset{" "}
                {fmt(r.rows[view.index].distance)}
                {recipe.distance !== r.rows[view.index].distance &&
                  " · plane moved independently"}
              </p>
              <div style={{ overflow: "auto", maxHeight: 190 }}>
                <table aria-label="Volume slices">
                  <thead>
                    <tr>
                      <th>Slab</th>
                      <th>Offset</th>
                      <th>Area</th>
                      <th>Volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.rows.map((row, i) => (
                      <tr key={i}>
                        <th scope="row">
                          <button
                            type="button"
                            aria-label={"Inspect slab " + (i + 1)}
                            aria-pressed={i === view.index}
                            onClick={() => apply({ ...view, index: i })}
                          >
                            {i + 1}
                          </button>
                        </th>
                        <td>{fmt(row.distance)}</td>
                        <td>{fmt(row.area)}</td>
                        <td>{fmt(row.contribution)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </details>
  );
}
