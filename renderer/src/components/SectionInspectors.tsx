import { continueEquation } from "@math3d/core";
import { useState } from "react";
import { inspectXY, jacobianXY } from "@math3d/core";

export const fmt = (v: number) => Number(v.toPrecision(6)).toString();
function Inputs({
  fields,
  edit,
}: {
  fields: Record<string, string>;
  edit: (k: string, v: string) => void;
}) {
  return (
    <div className="cut-controls">
      {Object.entries(fields).map(([k, v]) => (
        <label key={k}>
          {k}
          <input
            value={v}
            maxLength={120}
            onChange={(e) => edit(k, e.target.value)}
          />
        </label>
      ))}
    </div>
  );
}
function show(run: () => React.ReactNode) {
  try {
    return run();
  } catch (e) {
    return <p role="alert">{(e as Error).message}</p>;
  }
}
function number(s: string) {
  if (!s.trim() || !Number.isFinite(+s))
    throw Error("Enter finite coordinates");
  return +s;
}
export function PointInspector() {
  const [p, set] = useState({
    f: "x^2-y^2",
    g: "x*y",
    x: "0",
    y: "0",
    dx: "1",
    dy: "0",
  });
  return (
    <details>
      <summary>Point and tangent plane</summary>
      <Inputs fields={p} edit={(k, v) => set({ ...p, [k]: v })} />
      {show(() => {
        const [x, y, u, v] = [p.x, p.y, p.dx, p.dy].map(number);
        const d = inspectXY(p.f, x, y, u, v),
          j = jacobianXY(p.f, p.g, x, y);
        const [a, b] = d.gradient;
        return (
          <div>
            <strong>{d.classification}</strong> · ∇f = (
            {d.gradient.map(fmt).join(", ")}) · Dᵤf = {fmt(d.directional)}
            <p>
              Jacobian (f,g) = {JSON.stringify(j.jacobian)} · Hessian f ={" "}
              {JSON.stringify(d.hessian)}
            </p>
            <p>
              Tangent plane z = {fmt(d.value)} + ({fmt(a)})(x − {x}) + ({fmt(b)}
              )(y − {y})
            </p>
          </div>
        );
      })}
    </details>
  );
}

export function BranchInspector() {
  const [p, set] = useState({
    F: "y-x^2",
    x0: "-1",
    y0: "1",
    step: "0.05",
    steps: "60",
  });
  const [idx, pick] = useState(0);
  return (
    <details>
      <summary>Continue F(x,y) = 0</summary>
      <p>
        Follow x as parameter y varies. Use a signed step to reverse direction.
      </p>
      <Inputs
        fields={p}
        edit={(k, v) => {
          set({ ...p, [k]: v });
          pick(0);
        }}
      />
      {show(() => {
        const { samples, folds, candidates, stop } = continueEquation(
          p.F,
          ...([p.x0, p.y0, p.step, p.steps].map(number) as [
            number,
            number,
            number,
            number,
          ]),
        );
        const project = (key: "x" | "y") => {
          const values = samples.map((p) => p[key]),
            min = Math.min(...values),
            span = Math.max(...values) - min || 1;
          return (p: (typeof samples)[number]) => (p[key] - min) / span;
        };
        const X = project("x"),
          Y = project("y"),
          q = samples[idx] ?? samples[0];
        return (
          <>
            <svg
              viewBox="0 0 340 146"
              style={{ maxHeight: 200, width: "100%" }}
              aria-label="Solution branch"
            >
              <polyline
                fill="none"
                stroke="#168d93"
                strokeWidth={2}
                points={samples
                  .map((p) => [12 + 316 * X(p), 134 - 122 * Y(p)].join(","))
                  .join(" ")}
              />
              {[...folds, ...candidates, q].map((p, i) => (
                <circle
                  key={i}
                  cx={12 + 316 * X(p)}
                  cy={134 - 122 * Y(p)}
                  r={p === q ? 4 : 6}
                  fill={p === q ? "#2977d4" : "#e89822"}
                />
              ))}
            </svg>
            <label>
              Branch sample
              <input
                type="range"
                min={0}
                max={samples.length - 1}
                value={idx}
                onChange={(e) => pick(+e.target.value)}
              />
            </label>
            <p>
              x = {fmt(q.x)} · y = {fmt(q.y)} · |F| = {fmt(q.residual)}
            </p>
            <p>
              {folds.length} turning points · {candidates.length} bifurcation
              candidates · {stop}
            </p>
          </>
        );
      })}
    </details>
  );
}
