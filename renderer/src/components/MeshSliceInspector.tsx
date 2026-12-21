import { ringSliceAt } from "@math3d/core";
import { useMemo } from "react";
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
          <Overlay row={row} />
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Area convergence">
              <thead>
                <tr>
                  <th>Grid</th>
                  <th>Mesh area</th>
                  <th>Absolute error</th>
                  <th>Order</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((v) => (
                  <tr key={v.n}>
                    <th>
                      <button
                        type="button"
                        aria-pressed={n === v.n}
                        onClick={() => select(v.n)}
                      >
                        {v.n}²
                      </button>
                    </th>
                    {[v.area, v.areaError, v.observedOrder].map((q, i) => (
                      <td key={i}>{q === null ? "—" : fmt(q)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            Order compares successive area errors. A dash means the ratio is
            undefined or the contours did not match.
          </small>
          <p>
            <a
              download="mesh-slice.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(
                  JSON.stringify({
                    format: "math3d.mesh-slice/1",
                    selected: n,
                    ...result,
                  }),
                )
              }
            >
              Export measured run
            </a>
          </p>
        </section>
      )}
    </details>
  );
}
function Overlay({ row }: { row: Study["rows"][number] }) {
  const { R, r, h, n } = row;
  const slice = useMemo(() => ringSliceAt(R, r, h, n), [R, r, h, n]);
  const scale = 94 / (R + r);
  return (
    <div className="cut-pair">
      <figure>
        <figcaption>Mesh edges and dashed reference</figcaption>
        <svg
          role="img"
          aria-label="Analytic circles and measured contours"
          viewBox="-100 -100 200 200"
        >
          {slice.loops.map((loop, i) => (
            <g key={i} fill="none">
              {loop.rho !== null && (
                <circle
                  r={loop.rho * scale}
                  stroke="currentColor"
                  strokeDasharray="3 2"
                />
              )}
              <polyline
                stroke={i ? "#db7618" : "#159a94"}
                strokeWidth="1.65"
                points={[
                  ...loop.vertices,
                  ...(loop.closed ? [loop.vertices[0]] : []),
                ]
                  .map(([x, y]) => x * scale + "," + -y * scale)
                  .join(" ")}
              />
            </g>
          ))}
        </svg>
      </figure>
      <div>
        {row.loops.map((p, i) => (
          <p key={i}>
            <strong>{p.branch}</strong> · {p.samples} vertices
            <br />
            Length {fmt(p.length)} · max radial error{" "}
            {p.radialError === null ? "—" : fmt(p.radialError)}
          </p>
        ))}
        {!row.loops.length && <p>No sampled contour at this height.</p>}
      </div>
    </div>
  );
}
