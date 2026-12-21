import { continueEquation } from "@math3d/core";
import { useMemo, useState } from "react";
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
  const [input, apply] = useState(p);
  const [message, tell] = useState("");
  const result = useMemo(
    () =>
      continueEquation(
        input.F,
        number(input.x0),
        number(input.y0),
        number(input.step),
        number(input.steps),
      ),
    [input],
  );
  const stale = JSON.stringify(input) !== JSON.stringify(p);
  function run() {
    try {
      continueEquation(
        p.F,
        number(p.x0),
        number(p.y0),
        number(p.step),
        number(p.steps),
      );
      apply(p);
      pick(0);
      tell("");
    } catch (e) {
      tell((e as Error).message);
    }
  }
  return (
    <details>
      <summary>Continue F(x,y) = 0</summary>
      <p>
        Follow x as parameter y varies. Use a signed step to reverse direction.
      </p>
      <Inputs fields={p} edit={(k, v) => set({ ...p, [k]: v })} />
      <button type="button" onClick={run}>
        Trace branch
      </button>
      <button
        type="button"
        disabled={!stale}
        onClick={() => {
          set(input);
          tell("");
        }}
      >
        Cancel edits
      </button>
      {message && <p role="alert">{message}</p>}
      {stale && <p>Historical branch · {input.F} = 0</p>}
      {show(() => {
        const { samples, folds, candidates, stop } = result;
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
              onClick={(e) => {
                const t = e.currentTarget.getScreenCTM();
                if (!t) return;
                const { x, y } = new DOMPoint(
                  e.clientX,
                  e.clientY,
                ).matrixTransform(t.inverse());
                const distance = samples.map((v) =>
                  Math.hypot(x - 12 - 316 * X(v), y - 134 + 122 * Y(v)),
                );
                const best = Math.min(...distance);
                const hits = distance.flatMap((d, i) =>
                  d <= best + 0.25 ? [i] : [],
                );
                pick(hits[(hits.indexOf(idx) + 1) % hits.length]);
              }}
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
            <details>
              <summary>Events and refinement · {result.events.length}</summary>
              <p>
                {result.acceptedSteps} accepted steps · {result.attempts.length}{" "}
                rejected trials
              </p>
              {result.events.map((e, i) => (
                <div key={i}>
                  <strong>{e.kind}</strong> · {e.reason} · ({fmt(e.point.x)},{" "}
                  {fmt(e.point.y)}) · ∇F ({fmt(e.point.a)}, {fmt(e.point.b)}) ·
                  |F| {fmt(e.point.residual)} · scaled determinant{" "}
                  {fmt(e.condition)}
                  <div>
                    Bracket {e.from}–{e.to} · chord length{" "}
                    {fmt(samples[e.to].arc - samples[e.from].arc)}
                    <button type="button" onClick={() => pick(e.from)}>
                      Before
                    </button>
                    <button type="button" onClick={() => pick(e.to)}>
                      After
                    </button>
                  </div>
                </div>
              ))}
              {result.attempts.slice(0, 10).map((e, i) => (
                <p key={i}>
                  Trial at {e.index} · {fmt(e.step)} · {e.reason}
                </p>
              ))}
            </details>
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
              Arc length ≈ {fmt(q.arc)} ·{" "}
              {Math.hypot(q.a, q.b) <= 1e-9
                ? "tangent unavailable · gradient rotation"
                : "tangent"}{" "}
              ({fmt(q.b / (Math.hypot(q.a, q.b) || 1))},{" "}
              {fmt(-q.a / (Math.hypot(q.a, q.b) || 1))}) × {result.orientation}
            </p>
            <div style={{ overflowX: "auto" }}>
              <table aria-label="Branch samples">
                <thead>
                  <tr>
                    {[
                      "Visit",
                      "x",
                      "y",
                      "Arc",
                      "Step",
                      "Corrections",
                      "Scaled |F|",
                    ].map((v) => (
                      <th key={v}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {samples.slice(Math.max(0, idx - 2), idx + 3).map((row) => {
                    const i = samples.indexOf(row);
                    return (
                      <tr key={i} aria-selected={idx === i}>
                        <td>
                          <button
                            type="button"
                            aria-pressed={i === idx}
                            onClick={() => pick(i)}
                          >
                            {i}
                          </button>
                        </td>
                        {[
                          row.x,
                          row.y,
                          row.arc,
                          row.step,
                          row.corrections,
                          row.scaledResidual,
                        ].map((v, j) => (
                          <td key={j}>{fmt(v)}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
