import { useState } from "react";
import type { Study } from "../kernel/experiment";
export function profileSeries(data: Study) {
  if (data.kind === "ring")
    return data.samples.map((s) => ({ x: s.t, a: s.K, b: s.meshK }));
  if (data.kind === "rotation")
    return data.samples.map((s) => ({ x: s.t, a: s.reference, b: s.integral }));
  return Array.from({ length: 321 }, (_, i) => {
    const x = (i - 160) / 40,
      q = x ** 3 + data.a * x + data.b;
    return {
      x,
      a: q < 0 ? null : Math.sqrt(q),
      b: q < 0 ? null : -Math.sqrt(q),
    };
  });
}
export function StudyProfile({ data }: { data: Study }) {
  const rows = profileSeries(data);
  const [fraction, move] = useState(0.5);
  const i = Math.round(fraction * (rows.length - 1)),
    sample = rows[i];
  const values = rows.flatMap((p) => [p.a ?? 0, p.b ?? 0]),
    lo = Math.min(0, ...values),
    span = Math.max(0, ...values) - lo || 1;
  const x = (i: number) => 26 + (440 * i) / (rows.length - 1),
    y = (v: number) => 162 - (146 * (v - lo)) / span;
  const line = (key: "a" | "b") =>
    rows
      .map((p, i) =>
        p[key] === null
          ? ""
          : (rows[i - 1]?.[key] == null ? "M" : "L") + x(i) + "," + y(p[key]),
      )
      .join(" ");
  const label =
    data.kind === "cubic"
      ? "Upper and lower real branches · −4 ≤ x ≤ 4"
      : data.kind === "rotation"
        ? "Circular integral and polygon estimate"
        : "Gaussian curvature · analytic and mesh";
  const fmt = (v: number | null) =>
    v == null ? "outside real domain" : Number(v.toPrecision(7));
  return (
    <div>
      <strong>{label}</strong>
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 490 184"
        style={{ width: "100%", maxHeight: 245 }}
      >
        <path
          d={"M26," + y(0) + "H466 M" + x(i) + ",12V164"}
          stroke="currentColor"
          opacity=".4"
        />
        <path d={line("a")} stroke="#098389" strokeWidth="3" fill="none" />
        <path
          d={line("b")}
          stroke="#e47628"
          strokeDasharray="5 3"
          strokeWidth="2.5"
          fill="none"
        />
        {sample.a !== null && (
          <circle cx={x(i)} cy={y(sample.a)} r="4" fill="#098389" />
        )}
      </svg>
      <label>
        Sample probe
        <input
          type="range"
          min={0}
          max={rows.length - 1}
          value={i}
          onChange={(e) => move(+e.target.value / (rows.length - 1))}
        />
      </label>
      <output>
        {data.kind === "cubic" ? "x" : "t"} = {fmt(sample.x)} · solid{" "}
        {fmt(sample.a)} · dashed {fmt(sample.b)} {data.unit}
      </output>
      {data.kind === "ring" && (
        <div>
          H = {fmt(data.samples[i].H)} u⁻¹ · I = (
          {data.samples[i].first.map(fmt).join(", ")}) · II = (
          {data.samples[i].second.map(fmt).join(", ")})
        </div>
      )}
      {data.kind === "rotation" && (
        <div>
          Point ({fmt(data.samples[i].x)}, {fmt(data.samples[i].y)}) m · total
          error {fmt(data.error)} ≤ {fmt(data.bound)}
        </div>
      )}
      {data.kind === "cubic" && (
        <div>
          Exact integer witness ({data.x}, {data.y}) ·{" "}
          {data.member ? "on curve" : "off curve"} · cursor values are sampled
        </div>
      )}
    </div>
  );
}
