import { useEffect, useState } from "react";
import type { Fields } from "./FieldSection";
export function SectionFamily({ open }: { open: (s: Fields) => void }) {
  const [a, set] = useState(-1),
    [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(
      () => set((v) => (v >= 2 ? -2 : Math.round((v + 0.05) * 100) / 100)),
      90,
    );
    return () => clearInterval(id);
  }, [playing]);
  const points = Array.from({ length: 81 }, (_, i) => i / 20 - 2);
  const path = (fn: (x: number) => number) =>
    points.map((x) => [150 + 65 * x, 145 - 30 * fn(x)].join(",")).join(" ");
  const tangent = (p: number) => (x: number) => 2 * p * x - p * p;
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) play(false);
      }}
    >
      <summary>Curve family and envelope</summary>
      <p>y = 2ax − a² · ∂y/∂a = 2(x − a) · envelope y = x²</p>
      <svg
        viewBox="0 0 300 180"
        aria-label="Animated tangent family"
        style={{ width: "100%", maxHeight: 230 }}
      >
        {points
          .filter((_, i) => i % 5 === 0)
          .map((v) => (
            <polyline
              key={v}
              points={path(tangent(v))}
              stroke="#8d9eb0"
              opacity=".45"
              fill="none"
            />
          ))}
        <polyline
          points={path((x) => x * x)}
          stroke="#09887d"
          strokeWidth={2}
          fill="none"
        />
        <polyline
          points={path(tangent(a))}
          stroke="#307acc"
          strokeWidth={2}
          fill="none"
        />
        <circle cx={150 + 65 * a} cy={145 - 30 * a * a} r={4} fill="#f89621" />
      </svg>
      <label>
        Family a = {a}
        <input
          type="range"
          min="-2"
          max="2"
          step=".05"
          value={a}
          onChange={(e) => {
            play(false);
            set(+e.target.value);
          }}
        />
      </label>
      <button type="button" onClick={() => play(!playing)}>
        {playing ? "Pause" : "Animate"}
      </button>
      <button
        type="button"
        onClick={() => {
          play(false);
          open({
            kind: "fields",
            f: "y-(" + 2 * a + ")*x+(" + a + ")^2",
            g: "0",
            bound: 5,
          });
        }}
      >
        Use tangent
      </button>
      <button
        type="button"
        onClick={() => {
          play(false);
          open({
            kind: "fields",
            f: "y-x^2",
            g: "0",
            bound: 5,
            driver: { min: -2, max: 2, includeMin: true, includeMax: true },
          });
        }}
      >
        Use envelope
      </button>
    </details>
  );
}
