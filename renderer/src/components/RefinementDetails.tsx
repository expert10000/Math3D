import type { AdaptiveVolume } from "@math3d/core";
const fmt = (x: number) => Number(x.toPrecision(6));
export function RefinementDetails({
  r,
  index,
}: {
  r: AdaptiveVolume;
  index: number;
}) {
  const row = r.rows[index];
  return (
    <section aria-label="Refinement details">
      <p>
        Seed {row.seed + 1} of {r.initial.slabs} · depth {row.depth} · width{" "}
        {fmt(row.width)} · interval [{fmt(row.lower)}, {fmt(row.upper)}]
      </p>
      <details>
        <summary>Split history ({r.splits.length})</summary>
        <ol style={{ maxHeight: 180, overflow: "auto" }}>
          {r.splits.map((s, i) => (
            <li key={i}>
              {fmt(s.distance)} · {s.reason} · depth {s.depth}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
