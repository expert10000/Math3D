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
