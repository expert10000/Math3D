import React from "react";
import {
  changedSources,
  routeEvidence,
  routeDimensions,
  stationCsv,
  assumptions,
} from "./geometry/routeReview.js";
import { tubePath } from "./geometry/tubePath.js";
import { fmt } from "./geometry/studyPlan.js";

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Diagram({ input, dimensions: d }) {
  const path = tubePath(input.path, input.values[3]);
  const line = path.stations(40).map((s) => path.frame(s).origin);
  const range = (i) => [Math.min(...line.map((p) => p[i])), Math.max(...line.map((p) => p[i]))];
  const [x, X] = range(0),
    [z, Z] = range(2);
  const scale = Math.min(220 / (Z - z), 88 / (X - x));
  const xy = ([u, , v]) => [136 + (v - (Z + z) / 2) * scale, 63 + ((X + x) / 2 - u) * scale];
  return (
    <>
      <svg viewBox="0 0 272 133" width="100%" aria-label="Dimensioned XZ centerline" role="img">
        <polyline points={line.map(xy).join(" ")} stroke="#087e78" fill="none" strokeWidth="4" />
        {[
          0,
          path.inlet,
          path.end1,
          ...(path.delta ? [path.start2, path.start2 + Math.abs(path.r2 * path.delta)] : []),
          path.length,
        ].map((s, i) => {
          const [cx, cy] = xy(path.frame(s).origin);
          return <circle key={i} cx={cx} cy={cy} r="3.5" fill="#b9531e" stroke="white" />;
        })}
        <path d="M25 114v7m0 -4h222m0 -3v7" stroke="#698391" />
        <text x="136" y="130" textAnchor="middle" fontSize="10" fill="currentColor">
          Z span {fmt(Z - z)} u
        </text>
        <text x="136" y="11" textAnchor="middle" fontSize="10" fill="currentColor">
          X span {fmt(X - x)} u
        </text>
      </svg>
      <small>
        Inlet {fmt(d.inlet)} u · R₁ {fmt(d.radius)} u at {d.angle}°
        {d.secondRadius > 0 && (
          <>
            {" "}
            · connector {fmt(d.connector)} u · R₂ {fmt(d.secondRadius)} u at {fmt(d.secondTurn)}°
          </>
        )}{" "}
        · outlet {fmt(d.outlet)} u
      </small>
      <small>
        Ports ({d.start.map(fmt).join(", ")}) → ({d.end.map(fmt).join(", ")})
      </small>
    </>
  );
}
function GapChart({ row }) {
  const max = Math.max(row.gap, ...row.samples, 1e-8),
    y = (v) => 47 - (41 * v) / max;
  return (
    <svg viewBox="0 0 260 53" width="100%" role="img" aria-label={row.label + " clearance and required gap"}>
      <path d={"M4 " + y(row.gap) + "H256"} stroke="#b53f26" strokeDasharray="4 3" strokeWidth="1.5" />
      <polyline
        points={row.samples.map((v, i) => [4 + (252 * i) / 40, y(v)]).join(" ")}
        fill="none"
        stroke="#087e78"
        strokeWidth="2"
      />
    </svg>
  );
}
function Evidence({ input, review }) {
  const dimensions = routeDimensions(input);
  return (
    <div className="tube-evidence">
      <strong>
        {review.status === "clear"
          ? "Clearance verified"
          : review.status === "contact"
            ? "Gap threshold reached"
            : "Clearance unresolved"}{" "}
        · {fmt(review.length)} u
      </strong>
      <Diagram input={input} dimensions={dimensions} />
      <small>
        Section {fmt(review.area)} u² · wall {fmt(review.wall)} u
      </small>
      <small>Inlet to outlet · green distance, dashed required gap</small>
      {review.checks.map((row) => (
        <div key={row.id} className="tube-blocker">
          <strong>
            {row.label} · {row.status}
          </strong>
          <small>
            {row.solid ? "Box" : "Surface"} · required {fmt(row.gap)} u · sampled min {fmt(row.minimum)} u
          </small>
          {row.status === "clear" ? (
            <span>Bound ≥ {fmt(row.lower)} u</span>
          ) : (
            row.first !== null && (
              <span>
                {row.status === "contact" ? "First threshold" : "Sampled hit"} at {fmt(row.first)} u
              </span>
            )
          )}
          <GapChart row={row} />
          <small title={row.revision}>
            {row.id} · revision {row.revision.slice(7, 17)}
          </small>
        </div>
      ))}
      <small>{assumptions}</small>
      <div className="row31">
        <button onClick={() => download("route-stations.csv", "text/csv;charset=utf-8", stationCsv(review))}>
          Export stations CSV
        </button>
        <button
          onClick={() =>
            download(
              "route-review.json",
              "application/json",
              JSON.stringify({ input, dimensions, assumptions, review }, null, 2),
            )
          }
        >
          Export review JSON
        </button>
      </div>
    </div>
  );
}
export function RouteReview({ result, previous }) {
  const review = routeEvidence(result.input, result.inspection);
  return (
    <details className="tube-routing" data-testid="route-review" open>
      <summary>Route review{result.pair ? " · B" : ""}</summary>
      {previous && (
        <p data-testid="previous-review">
          Saved {previous.review.status} · {fmt(previous.review.length)} u. Rechecked as a copy. Use a new
          checkpoint name to keep both.
        </p>
      )}
      <Evidence input={result.input} review={review} />
    </details>
  );
}
export function SavedReview({ record, api }) {
  const { input, review } = record;
  if (!review) return null;
  const changed = changedSources(review, api.sources);
  return (
    <div data-testid="saved-route">
      <small>
        {changed.length
          ? "Stale · " + changed.map((r) => r.label).join(", ") + " changed or unavailable"
          : "Obstacle revisions match"}
      </small>
      <button onClick={() => api.recheck(record)}>Recheck route</button>
      <details>
        <summary>Saved evidence</summary>
        <Evidence input={input} review={review} />
      </details>
    </div>
  );
}
