import { sectionSweep, type SliceMesh, type SectionVector } from "@math3d/core";
import { useState } from "react";
export function PlaneSweep({
  shape,
  limit,
  normal,
  jump,
}: {
  shape: SliceMesh;
  limit: number;
  normal: SectionVector;
  jump: (d: number) => void;
}) {
  const [rows, set] = useState<ReturnType<typeof sectionSweep>>();
  const [error, tell] = useState("");
  const span = Math.ceil(limit * 1.1);
  const count = Math.min(32, Math.floor(3200000 / shape.indices.length) - 1);
  return (
    <details>
      <summary>Section sweep</summary>
      <p>
        Look for changes in the sampled paths. Intermediate transitions may be
        missed.
      </p>
      <button
        type="button"
        onClick={() => {
          try {
            set(sectionSweep(shape, normal, [-span, span, (2 * span) / count]));
            tell("");
          } catch (e) {
            tell((e as Error).message);
          }
        }}
      >
        Scan offsets
      </button>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <div style={{ overflow: "auto", maxHeight: 240 }}>
          <table aria-label="Section sweep samples">
            <thead>
              <tr>
                <th>Offset</th>
                <th>Paths</th>
                <th>Holes</th>
                <th>Area</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.distance}>
                  <td>
                    <button type="button" onClick={() => jump(r.distance)}>
                      {Number(r.distance.toPrecision(5))}
                    </button>
                  </td>
                  <td>{r.count}</td>
                  <td>{r.holes}</td>
                  <td>{r.area?.toPrecision(5) ?? "—"}</td>
                  <td>
                    {r.status}
                    {r.change ? " · changed" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
