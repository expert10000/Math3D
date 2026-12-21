import { useState } from "react";
import { ringSliceStudy } from "@math3d/core";
import type { Cut } from "./RingViews";
import { fmt } from "./SectionInspectors";
type Study = ReturnType<typeof ringSliceStudy>;
export function MeshSliceInspector({ R, r, h }: Cut) {
  const [result, set] = useState<Study>(),
    [error, note] = useState("");
  const [n, select] = useState(16);
  const command = "M3DMeshSection[" + [R, r, h].join(",") + "]";
  const row = result?.rows.find((v) => v.n === n);
  return (
    <details>
      <summary>Triangle mesh sections</summary>
      <code>{command}</code>
      <p>
        Slice the native Z-axis mesh at the current height. The polygon area
        excludes the inner disk. Distances use model units.
      </p>
      <button
        type="button"
        onClick={() => {
          try {
            set(ringSliceStudy(R, r, h));
            note("");
          } catch (e) {
            note(String(e));
          }
        }}
      >
        Measure contours
      </button>
      {error && <p role="alert">{error}</p>}
      {result && row && (
        <section aria-label="Mesh slice measurements">
          <p role="status">
            {command === result.command ? "Current" : "Historical"} ·{" "}
            {result.command} · {row.kind}
          </p>
          <label>
            Segments per axis
            <select value={n} onChange={(e) => select(+e.target.value)}>
              {result.rows.map((v) => (
                <option key={v.n}>{v.n}</option>
              ))}
            </select>
          </label>
          <p>
            {row.matched
              ? row.loops.length + " matched contours"
              : "Unresolved topology"}{" "}
            · reference area {fmt(row.referenceArea)}
          </p>
        </section>
      )}
    </details>
  );
}
