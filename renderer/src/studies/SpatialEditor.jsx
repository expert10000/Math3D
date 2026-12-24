import React from "react";
import { PortPicker, coords } from "./PortPicker";
import { controls } from "./geometry/spatialRoute.js";
import { fmt } from "./geometry/studyPlan.js";

function Projection({ plane, points, move }) {
  const [a, b] = plane.split("").map((c) => "XYZ".indexOf(c));
  const shift = points[0].map((x, i) => (x + points[4][i]) / 2);
  const scale =
    53 /
    Math.max(1, ...points.filter((_, i) => i !== 2).flatMap((p) => p.map((x, j) => Math.abs(x - shift[j]))));
  const xy = (p) => [100 + (p[a] - shift[a]) * scale, 80 - (p[b] - shift[b]) * scale];
  function drag(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());
    move({ [a]: shift[a] + (p.x - 100) / scale, [b]: shift[b] + (80 - p.y) / scale });
  }
  const [x, y] = xy(points[2]);
  return (
    <svg
      className="dial31"
      viewBox="0 0 200 160"
      aria-label={plane + " waypoint"}
      width="100%"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
      }}
    >
      <text x="5" y="16" fill="currentColor">
        {plane}
      </text>
      <path d="M0 80H200M100 0V160" stroke="#90aabe" strokeDasharray="3" />
      <polyline
        points={points.map((p) => xy(p).join(",")).join(" ")}
        fill="none"
        stroke="#087e78"
        strokeWidth="3"
      />
      <circle cx={x} cy={y} r="8" fill="#dc641c" />
    </svg>
  );
}
export function SpatialEditor({ api }) {
  const { input, change, result } = api;
  const [plane, setPlane] = React.useState("XZ");
  if (input.stage === 0) return <PortPicker api={api} />;
  const pts = controls(input).map((v) => v.toArray()),
    mid = pts[2];
  function move(patch) {
    change({ ...input, waypoint: mid.map((v, i) => (i in patch ? Number(patch[i].toFixed(5)) : v)) });
  }
  if (input.stage === 1)
    return (
      <>
        <div className="row31">
          {["XY", "XZ", "YZ"].map((v) => (
            <button key={v} aria-pressed={plane === v} onClick={() => setPlane(v)}>
              {v}
            </button>
          ))}
          <button onClick={() => change({ ...input, waypoint: null })}>Center</button>
        </div>
        {pts.flat().every(Number.isFinite) && <Projection plane={plane} points={pts} move={move} />}
        <div className="row31">
          {mid.map((v, i) => (
            <label key={i}>
              {"XYZ"[i]}
              <input
                aria-label={"Waypoint " + "XYZ"[i]}
                type="number"
                step=".1"
                value={Number.isFinite(v) ? v : ""}
                onChange={(e) => move({ [i]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
        {result.route?.path.bends.map(({ axis, angle }, i) => (
          <small key={i}>
            Bend {i + 1} · {fmt((angle * 180) / Math.PI)}° · plane normal ({coords(axis.toArray())})
          </small>
        ))}
      </>
    );
  const route = result.route;
  return route ? (
    <>
      <label>
        Section station · {fmt(input.station * route.path.length)} u
        <input
          type="range"
          min="0"
          max="1"
          step=".005"
          value={input.station}
          onChange={(e) => change({ ...input, station: e.target.valueAsNumber })}
        />
      </label>
      <small>
        Center ({coords(route.station.origin)})<br />
        Tangent ({coords(route.station.tangent)})
      </small>
    </>
  ) : null;
}
