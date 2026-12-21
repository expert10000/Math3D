import { useState } from "react";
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
  const children = r.rows.filter((p) => p.seed === row.seed);
  const old = r.initial.rows[row.seed].contribution;
  const sum = children.some((p) => p.contribution === null)
    ? null
    : children.reduce((t, p) => t + p.contribution!, 0);
  const [eventsOnly, filter] = useState(false);
  const events = r.pending.filter((p) => p.reason !== "area");
  const visible = eventsOnly ? events : r.pending;
  const next = events.find((p) => p.left > index) ?? events[0];
  const previous =
    events
      .slice()
      .reverse()
      .find((p) => p.left < index) ?? events.at(-1);
  return (
    <section aria-label="Refinement details">
      <p>
        Seed {row.seed + 1} of {r.initial.slabs} · depth {row.depth} · width{" "}
        {fmt(row.width)} · interval [{fmt(row.lower)}, {fmt(row.upper)}]
      </p>
      <p aria-label="Local comparison">
        Seed contribution {old === null ? "unavailable" : fmt(old)} ·{" "}
        {children.length} final slabs · combined{" "}
        {sum === null ? "unavailable" : fmt(sum)}
        {old !== null && sum !== null && <> · signed change {fmt(sum - old)}</>}
      </p>
      <button
        type="button"
        disabled={!previous}
        onClick={() => previous && jump(previous.left)}
      >
        Previous transition
      </button>
      <button
        type="button"
        disabled={!next}
        onClick={() => next && jump(next.left)}
      >
        Next transition
      </button>
      <span> {events.length} unresolved transition intervals</span>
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
        <label>
          <input
            type="checkbox"
            checked={eventsOnly}
            onChange={(e) => filter(e.target.checked)}
          />{" "}
          Transitions only
        </label>
        <ul
          aria-label="Remaining intervals"
          style={{ maxHeight: 200, overflow: "auto" }}
        >
          {visible.map((p) => (
            <li key={p.left}>
              {p.reason === "area"
                ? "Area change"
                : p.reason === "topology"
                  ? "Topology change"
                  : "Unresolved cut"}{" "}
              {p.reason !== "unresolved" && (
                <> · {fmt(100 * p.change)}% of peak</>
              )}{" "}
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
