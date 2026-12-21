import type { AdaptiveVolume } from "@math3d/core";
const fmt = (x: number) => Number(x.toPrecision(6));
export function RefinementDetails({
  r,
  index,
  jump,
}: {
  r: AdaptiveVolume;
  index: number;
  jump: (i: number) => void;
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
      <details>
        <summary>Remaining intervals ({r.pending.length})</summary>
        <p>
          These are neighboring samples. The event location remains unresolved.
          Changes between samples can be missed.
        </p>
        <ul
          aria-label="Remaining intervals"
          style={{ maxHeight: 200, overflow: "auto" }}
        >
          {r.pending.map((p) => (
            <li key={p.left}>
              {p.reason === "area"
                ? "Area change"
                : p.reason === "topology"
                  ? "Topology change"
                  : "Unresolved cut"}{" "}
              · {fmt(100 * p.change)}% of peak{" "}
              {[p.left, p.right].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={i === index}
                  onClick={() => jump(i)}
                >
                  {fmt(r.rows[i].distance)} · {r.rows[i].paths} paths ·{" "}
                  {r.rows[i].holes} holes
                </button>
              ))}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
