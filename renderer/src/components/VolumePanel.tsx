import { useState, useRef, useEffect } from "react";
import VolumeWorker from "../workers/sectionVolumeWorker.ts?worker&inline";
import type { SectionVolume } from "@math3d/core";
import type { PlaneRecipe } from "./PlaneInspector";
export type VolumeView = { report: SectionVolume; index: number };
export function VolumePanel({
  recipe,
  view,
  apply,
}: {
  recipe: PlaneRecipe;
  view?: VolumeView;
  apply: (v: VolumeView) => void;
}) {
  const [slabs, choose] = useState(view?.report.slabs ?? 32);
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
  function run() {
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
        else apply({ report: data.report, index: Math.floor(slabs / 2) });
      };
      w.postMessage({ ...recipe, slabs });
    } catch (e) {
      cancel();
      tell((e as Error).message);
    }
  }
  const r = view?.report;
  return (
    <details>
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
          onChange={(e) => choose(+e.target.value)}
          disabled={busy}
        >
          {[16, 32, 64].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>{" "}
      <button type="button" onClick={busy ? cancel : run}>
        {busy ? "Cancel calculation" : "Estimate volume"}
      </button>
      {error && <p role="alert">{error}</p>}
      {r && <p>Volume · {r.volume ?? "unavailable"}</p>}
    </details>
  );
}
