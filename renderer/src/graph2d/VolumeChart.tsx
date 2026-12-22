import { useState } from "react";
import type { VolumeView } from "../components/VolumePanel";
import { pointTableStore } from "./pointTableStore";
import { planeDownload } from "./PlaneActions";
import { profileMetrics, type ProfileMetric } from "./profileMetrics";
import {
  profileAction,
  profileSeries,
  largestSection,
  volumeCsv,
} from "./volumeSeries";
const fmt = (x: number) => Number(x.toPrecision(5));
export function VolumeChart({
  view,
  apply,
  commit,
}: {
  commit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void;
  view: VolumeView;
  apply: (v: VolumeView) => void;
}) {
  const { report, index, metric } = view;
  const [message, tell] = useState("");

  const rows = profileSeries(report, metric);
  const [showSeed, toggleSeed] = useState(true);
  const seed = "initial" in report ? profileSeries(report.initial, metric) : [];
  const peak = Math.max(...[...rows, ...seed].map((p) => p.y ?? 0)) || 1;
  const x = (t: number) =>
    38 + (286 * (t + report.extent)) / (2 * report.extent);
  const y = (v: number) => 116 - (100 * v) / peak;
  const current = rows[index];
  const largest = largestSection(report);
  const axis =
    metric === "cumulative" ? "Upper slab boundary" : "Midpoint offset";
  return (
    <div>
      <label>
        Profile quantity{" "}
        <select
          aria-label="Profile quantity"
          value={metric}
          onChange={(e) =>
            apply({ ...view, metric: e.target.value as ProfileMetric })
          }
        >
          {Object.entries(profileMetrics).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Selected slab {index + 1} of {report.slabs}
        <input
          type="range"
          min="1"
          max={report.slabs}
          step="1"
          aria-label="Selected slab"
          value={index + 1}
          onChange={(e) => apply({ ...view, index: +e.target.value - 1 })}
        />
      </label>
      <button
        type="button"
        disabled={largest < 0}
        onClick={() => apply({ ...view, index: largest, metric: "area" })}
      >
        Largest sampled area
      </button>
      {seed.length > 0 && (
        <label>
          <input
            type="checkbox"
            checked={showSeed}
            onChange={(e) => toggleSeed(e.target.checked)}
          />{" "}
          Show seed samples (hollow circles)
        </label>
      )}
      <svg
        role="img"
        aria-label="Section profile"
        viewBox="0 0 344 154"
        style={{
          width: "100%",
          maxHeight: 235,
          display: "block",
          cursor: "crosshair",
        }}
        onClick={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const px = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            m.inverse(),
          ).x;
          const i = rows.reduce(
            (best, p, j) =>
              Math.abs(x(p.x) - px) < Math.abs(x(rows[best].x) - px) ? j : best,
            0,
          );
          apply({ ...view, index: i });
        }}
      >
        {"initial" in report &&
          metric !== "cumulative" &&
          report.pending.map((pair) =>
            pair.reason === "area" ? null : (
              <rect
                key={pair.left}
                data-testid="topology-bracket"
                x={x(rows[pair.left].x)}
                y="16"
                width={Math.max(
                  1,
                  x(rows[pair.right].x) - x(rows[pair.left].x),
                )}
                height="100"
                fill="#e69034"
                opacity=".28"
              />
            ),
          )}
        <g fill="currentColor" fontSize="10">
          <path
            d="M38 12 V116 H324"
            stroke="currentColor"
            fill="none"
            opacity=".6"
          />
          <text x="34" y="119" textAnchor="end">
            0
          </text>
          <text x="38" y="10">
            {fmt(peak)}
          </text>
          <text x="38" y="130">
            {fmt(-report.extent)}
          </text>
          <text x="324" y="130" textAnchor="end">
            {fmt(report.extent)}
          </text>
          <text x="181" y="147" textAnchor="middle">
            {axis} (u)
          </text>
        </g>
        {rows.map((p, i) => {
          const a = rows[i - 1];
          return p.y === null ? (
            <text x={x(p.x)} y="70" key={i} fill="currentColor">
              ?
            </text>
          ) : (
            <g key={i}>
              {a && a.y !== null && (
                <line
                  x1={x(a.x)}
                  y1={y(a.y)}
                  x2={x(p.x)}
                  y2={y(p.y)}
                  stroke="#159789"
                  strokeWidth="2"
                />
              )}
              <circle cx={x(p.x)} cy={y(p.y)} r="2" fill="#159789" />
            </g>
          );
        })}
        {showSeed &&
          seed.map((p, i) =>
            p.y === null ? null : (
              <circle
                data-testid="seed-sample"
                key={i}
                cx={x(p.x)}
                cy={y(p.y)}
                r="3.5"
                stroke="currentColor"
                fill="none"
              />
            ),
          )}
        <line
          x1={x(current.x)}
          x2={x(current.x)}
          y1="14"
          y2="116"
          stroke="currentColor"
          strokeDasharray="3 3"
        />
        {current.y !== null && (
          <circle
            cx={x(current.x)}
            cy={y(current.y)}
            r="4"
            stroke="currentColor"
            fill="#fbad35"
          />
        )}
      </svg>
      {"initial" in report && (
        <p>
          Local width {fmt(report.rows[index].width)}
          {metric !== "cumulative" &&
            " · Amber bands mark possible transitions or unresolved cuts."}
        </p>
      )}
      <p>
        {axis} {fmt(current.x)} · {profileMetrics[metric]}{" "}
        {current.y === null ? "unavailable" : fmt(current.y)}
      </p>
      {commit && "initial" in report && (
        <button
          type="button"
          onClick={() => {
            try {
              commit(profileAction(report.initial, metric, pointTableStore));
              tell("Seed profile added to Graph as a snapshot.");
            } catch (e) {
              tell((e as Error).message);
            }
          }}
        >
          Plot seed in Graph
        </button>
      )}
      {commit && (
        <button
          type="button"
          onClick={() => {
            try {
              commit(profileAction(report, metric, pointTableStore));
              tell(profileMetrics[metric] + " added to Graph as a snapshot.");
            } catch (e) {
              tell((e as Error).message);
            }
          }}
        >
          Plot profile in Graph
        </button>
      )}
      <button
        type="button"
        onClick={() =>
          planeDownload(
            "section-profile.csv",
            volumeCsv(report),
            "text/csv;charset=utf-8",
          )
        }
      >
        Export profile CSV
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
