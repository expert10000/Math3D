import { useState } from "react";
import type { traceSections, SectionPoint } from "@math3d/core";
import { fmt } from "./SectionInspectors";
type Paths = ReturnType<typeof traceSections>["paths"];
export function SectionPaths({
  paths,
  bound,
  probe,
  onProbe,
}: {
  paths: Paths;
  bound: number;
  probe?: SectionPoint;
  onProbe?: (p: SectionPoint) => void;
}) {
  const [local, set] = useState<SectionPoint>();
  const cursor = probe ?? local;
  const hits = paths
    .map((p, i) => {
      const d = p.points.map((q) =>
        cursor ? Math.hypot(...q.map((x, k) => x - cursor[k])) : 0,
      );
      const distance = Math.min(...d);
      return { i, distance, index: d.indexOf(distance) };
    })
    .sort((a, b) => a.distance - b.distance);
  const active = hits[0];
  if (!active) return <p>No regular path resolved</p>;
  const lost =
    !!cursor &&
    (active.distance > bound * 0.15 || hits[1]?.distance === active.distance);
  const path = paths[active.i],
    index = active.index,
    point = path.points[index];
  function choose(p: SectionPoint) {
    set(p);
    onProbe?.(p);
  }
  const max = Math.max(
    1,
    ...paths.flatMap((p) => p.points.map((q) => Math.abs(q[2]))),
  );
  return (
    <>
      <label>
        Preview component{" "}
        <select
          value={lost ? "" : active.i}
          onChange={(e) => choose(paths[+e.target.value].points[0])}
        >
          {lost && (
            <option value="" disabled>
              Choose a component again
            </option>
          )}
          {paths.map((p, i) => (
            <option key={i} value={i}>
              {i + 1} ·{" "}
              {p.ambiguous
                ? "ambiguous"
                : p.clipped
                  ? "clipped"
                  : p.closed
                    ? "closed"
                    : "open"}{" "}
              · {p.points.length} samples
            </option>
          ))}
        </select>
      </label>
      <div className="cut-pair">
        {[false, true].map((tilt) => {
          const project = ([x, y, z]: SectionPoint) => [
            100 + (88 * x) / bound,
            100 - (tilt ? (38 * y) / bound + (50 * z) / max : (88 * y) / bound),
          ];
          const [cx, cy] = project(point);
          return (
            <figure key={String(tilt)}>
              <figcaption>
                {tilt ? "XZ oblique · scaled z" : "XY contours"}
              </figcaption>
              <svg
                viewBox="0 0 200 200"
                aria-label={tilt ? "Lifted intersection" : "Level curves"}
                onClick={(e) => {
                  const matrix = e.currentTarget.getScreenCTM();
                  if (!matrix) return;
                  const { x, y } = new DOMPoint(
                    e.clientX,
                    e.clientY,
                  ).matrixTransform(matrix.inverse());
                  let d = Infinity,
                    q = point;
                  for (const p of paths)
                    for (const v of p.points) {
                      const [a, b] = project(v),
                        next = Math.hypot(x - a, y - b);
                      if (next < d) {
                        q = v;
                        d = next;
                      }
                    }
                  choose(q);
                }}
              >
                <path
                  d="M6 100H194 M100 6V194"
                  stroke="#8392a6"
                  strokeWidth=".6"
                />
                {paths.map((p, i) => (
                  <polyline
                    key={i}
                    points={p.points.map((q) => project(q).join(",")).join(" ")}
                    fill="none"
                    stroke={!lost && active.i === i ? "#09887d" : "#7997bb"}
                    strokeWidth="1.7"
                  />
                ))}
                {!lost && <circle cx={cx} cy={cy} r="3.4" fill="#e58a15" />}
              </svg>
            </figure>
          );
        })}
      </div>
      {!lost && (
        <>
          <label>
            Path sample
            <input
              type="range"
              min={0}
              max={path.points.length - 1}
              value={index}
              onChange={(e) => choose(path.points[+e.target.value])}
            />
          </label>
          <p>
            ({point.map(fmt).join(", ")}) · residuals{" "}
            {path.residuals[index].map(fmt).join(", ")} · length ≈{" "}
            {fmt(path.length)}
          </p>
          <svg
            viewBox="0 0 300 42"
            style={{ height: 62, width: "100%" }}
            aria-label="Height residuals"
          >
            <polyline
              fill="none"
              stroke="#09887d"
              points={path.residuals
                .map(([a, b], i) =>
                  [
                    (i * 300) / (path.points.length - 1),
                    40 - (38 * Math.max(a, b)) / (path.maxResidual || 1),
                  ].join(","),
                )
                .join(" ")}
            />
            <path
              stroke="#e58a15"
              d={"M" + (index * 300) / (path.points.length - 1) + " 0v42"}
            />
          </svg>
        </>
      )}
    </>
  );
}
