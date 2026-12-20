import { useState } from "react";
import {
  pathRecipe,
  replayPath,
  surfacePathStudy,
  type PathRequest,
  type SurfaceDocument,
} from "@math3d/core";
type Run = ReturnType<typeof surfacePathStudy>;
const fmt = (x: number | null) =>
  x === null ? "—" : String(+x.toPrecision(6));
export function PathInspector({
  document,
  point,
  angle,
}: {
  document: SurfaceDocument;
  point: PathRequest["point"];
  angle: number;
}) {
  const [length, setLength] = useState("0.75"),
    [steps, setSteps] = useState<PathRequest["steps"]>(16);
  const [run, setRun] = useState<Run>(),
    [error, warn] = useState("");
  const [recipe, setRecipe] = useState("");
  function replay() {
    clear();
    try {
      const next = replayPath(document, recipe);
      setRun(next);
      setLength(String(next.request.length));
      setSteps(next.request.steps);
    } catch (e) {
      warn(String(e));
    }
  }
  function clear() {
    setRun(undefined);
    warn("");
  }
  function solve() {
    clear();
    try {
      setRun(
        surfacePathStudy(document, {
          point,
          angle,
          length: Number(length),
          steps,
        }),
      );
    } catch (e) {
      warn(String(e));
    }
  }
  return (
    <details>
      <summary>Geodesic and parallel transport</summary>
      <p>
        Start at the linked probe in the selected tangent direction. Length uses
        surface units.
      </p>
      <div className="sms-row">
        <label>
          Path length
          <input
            type="number"
            min="0.001"
            max="50"
            step="any"
            value={length}
            onChange={(e) => {
              clear();
              setLength(e.target.value);
            }}
          />
        </label>
        <label>
          RK4 intervals
          <select
            value={steps}
            onChange={(e) => {
              clear();
              setSteps(Number(e.target.value) as PathRequest["steps"]);
            }}
          >
            {[8, 16, 32, 64].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={solve}>
          Trace geodesic
        </button>
      </div>
      <button
        type="button"
        disabled={!run}
        onClick={() => run && setRecipe(pathRecipe(document, run.request))}
      >
        Copy settings to recipe
      </button>
      <label>
        Path recipe
        <textarea
          maxLength={2048}
          value={recipe}
          onChange={(e) => {
            clear();
            setRecipe(e.target.value);
          }}
        />
      </label>
      <button type="button" disabled={!recipe} onClick={replay}>
        Replay path
      </button>
      {error && <p role="alert">{error}</p>}
      {run && (
        <section aria-label="Path result">
          <p>
            Origin ({run.request.point.map(fmt).join(", ")}) · bearing{" "}
            {fmt((run.request.angle * 180) / Math.PI)}°
          </p>
          <p>
            {run.fine.status} · {run.fine.reason} · {run.fine.trajectory.length}{" "}
            accepted points
          </p>
          <PathView key={JSON.stringify(run.request)} run={run} />
          <p>Maximum frame drift {fmt(run.drift)}</p>
          {run.gap === null ? (
            <p>Endpoint comparison unavailable. Both paths must finish.</p>
          ) : (
            <p>
              Endpoint gap · {run.request.steps / 2} vs {run.request.steps}{" "}
              intervals · {fmt(run.gap)} surface units
            </p>
          )}
          <small>
            Frame drift measures speed, transported norm and orthogonality. The
            gap compares two numerical solutions.
          </small>
        </section>
      )}
    </details>
  );
}
function PathView({ run }: { run: Run }) {
  const points = run.fine.trajectory;
  const [index, select] = useState(points.length - 1);
  const p = points[index];
  if (!p) return null;
  const project = ([x, y, z]: readonly number[]) => [
    (x - y) / Math.sqrt(2),
    (x + y - 2 * z) / Math.sqrt(6),
  ];
  const path = points.map((a) => project(a.position));
  const x = path.map((a) => a[0]),
    y = path.map((a) => a[1]);
  const scale =
    Math.max(
      Math.max(...x) - Math.min(...x),
      Math.max(...y) - Math.min(...y),
      1e-10,
    ) / 140;
  const px = (i: number) =>
    110 + (x[i] - (Math.min(...x) + Math.max(...x)) / 2) / scale;
  const py = (i: number) =>
    95 + (y[i] - (Math.min(...y) + Math.max(...y)) / 2) / scale;
  const [dx, dy] = project(p.transport!.vector);
  return (
    <div className="sms-columns">
      <svg
        role="img"
        aria-label="Geodesic and transported vector"
        viewBox="0 0 220 190"
      >
        <polyline
          points={path.map((_, i) => px(i) + "," + py(i)).join(" ")}
          fill="none"
          stroke="#15969b"
          strokeWidth="2"
        />
        <circle cx={px(index)} cy={py(index)} r="4" fill="currentColor" />
        <path
          d={"M" + px(index) + " " + py(index) + "l" + 20 * dx + " " + 20 * dy}
          stroke="#dd762b"
          strokeWidth="2"
        />
        <circle
          cx={px(index) + 20 * dx}
          cy={py(index) + 20 * dy}
          r="2"
          fill="#dd762b"
        />
      </svg>
      <div>
        <label>
          Accepted sample
          <input
            type="range"
            min="0"
            max={points.length - 1}
            value={index}
            onChange={(e) => select(+e.target.value)}
          />
        </label>
        <p>
          s = {fmt(p.time)} · UV ({p.parameters.map(fmt).join(", ")})<br />
          XYZ ({p.position.map(fmt).join(", ")})
        </p>
        <small>
          Isometric projection · orange vector is parallel transported. Vector
          scale is independent of path length.
        </small>
        <p>
          ‖W‖ = {fmt(p.transport!.norm)} · W · T ={" "}
          {fmt(p.transport!.dotVelocity)}
        </p>
      </div>
    </div>
  );
}
