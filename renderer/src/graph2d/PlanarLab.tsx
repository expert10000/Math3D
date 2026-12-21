import { ViewRecipe } from "./ViewRecipe";
import { readLab, useLabStorage } from "./graphLabStorage";
import { useMemo, useState } from "react";
import type { Graph2DAuthoringAction } from "@math3d/core";
import { planarStudy, type XY } from "./planarStudy";
const fmt = (x: number) => String(+x.toPrecision(5));
export function PlanarLab({
  commit,
  scope,
  initialSeed,
}: {
  initialSeed?: XY;
  scope: string;
  commit?: (a: Graph2DAuthoringAction) => void;
}) {
  const key = scope + ".field";
  const [init] = useState(() => readLab(key));
  const [p, P] = useState<string>(init?.p ?? "-y"),
    [q, Q] = useState<string>(init?.q ?? "x"),
    [seed, place] = useState<XY>(init?.seed ?? initialSeed ?? [1, 0]),
    [index, pick] = useState<number>(init?.index ?? 0),
    [message, tell] = useState("");
  const { status, raw } = useLabStorage(key, {
    kind: "field",
    p,
    q,
    seed,
    index,
  });
  const data = useMemo(() => {
    try {
      return planarStudy(p, q, seed);
    } catch (e) {
      return String(e);
    }
  }, [p, q, seed]);
  function reset() {
    tell("");
    pick(0);
  }
  const selected =
    typeof data === "string" ? null : (data.samples[index] ?? data.samples[0]);
  return (
    <>
      <h3>Planar field</h3>
      <small>{status}</small>
      <ViewRecipe
        storageKey={key}
        raw={raw}
        apply={(v) => {
          if (!planarStudy(v.p, v.q, v.seed).samples[v.index])
            throw Error("Unknown streamline sample.");
          P(v.p);
          Q(v.q);
          place(v.seed);
          pick(v.index);
          tell("");
        }}
      />
      <p>
        Native XY · unitless · [−2, 2]². Select a seed on the plane, then follow
        the speed profile.
      </p>
      <div className="gux-controls">
        <label>
          P(x,y)
          <input
            value={p}
            maxLength={128}
            onChange={(e) => {
              reset();
              P(e.target.value);
            }}
          />
        </label>
        <label>
          Q(x,y)
          <input
            value={q}
            maxLength={128}
            onChange={(e) => {
              reset();
              Q(e.target.value);
            }}
          />
        </label>
        {seed.map((v, i) => (
          <label key={i}>
            Seed {i ? "y" : "x"}
            <input
              type="number"
              step=".1"
              min="-2"
              max="2"
              value={v}
              onChange={(e) => {
                reset();
                place(
                  i ? [seed[0], +e.target.value] : [+e.target.value, seed[1]],
                );
              }}
            />
          </label>
        ))}
      </div>
      {typeof data === "string" ? (
        <p role="alert">{data}</p>
      ) : (
        selected && (
          <>
            <div className="gux-tiles">
              <svg
                viewBox="-2.2 -2.2 4.4 4.4"
                role="img"
                aria-label="Planar streamlines"
                style={{ aspectRatio: "1" }}
                onClick={(e) => {
                  const m = e.currentTarget.getScreenCTM();
                  if (!m) return;
                  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    m.inverse(),
                  );
                  if (Math.max(Math.abs(pt.x), Math.abs(pt.y)) <= 2) {
                    reset();
                    place([pt.x, -pt.y]);
                  }
                }}
              >
                <rect
                  x="-2"
                  y="-2"
                  width="4"
                  height="4"
                  stroke="currentColor"
                  opacity=".3"
                  strokeWidth=".01"
                  fill="none"
                />
                <path
                  d="M-2 0H2M0 -2V2"
                  stroke="currentColor"
                  opacity=".45"
                  strokeWidth=".012"
                />
                {data.arrows.map(
                  ({ a: [x, y], v: [u, v] }, i) =>
                    Math.hypot(u, v) > 0 && (
                      <path
                        key={i}
                        d="M-.12 0H.12L.055 -.045M.12 0L.055 .045"
                        fill="none"
                        stroke="#28889d"
                        strokeWidth=".018"
                        transform={
                          "translate(" +
                          x +
                          " " +
                          -y +
                          ") rotate(" +
                          (-Math.atan2(v, u) * 180) / Math.PI +
                          ")"
                        }
                      />
                    ),
                )}
                <polyline
                  stroke="#e79436"
                  fill="none"
                  strokeWidth=".035"
                  points={data.samples
                    .map(({ a }) => a[0] + "," + -a[1])
                    .join(" ")}
                />
                <circle
                  cx={selected.a[0]}
                  cy={-selected.a[1]}
                  r=".07"
                  fill="currentColor"
                />
              </svg>
              <div>
                <h4>Speed along streamline</h4>
                <Speed
                  samples={data.samples}
                  index={Math.min(index, data.samples.length - 1)}
                  pick={pick}
                />
                <label>
                  Streamline sample
                  <input
                    type="range"
                    min="0"
                    max={data.samples.length - 1}
                    value={index}
                    onChange={(e) => pick(+e.target.value)}
                  />
                </label>
                <p>
                  XY ({selected.a.map(fmt).join(", ")}) · F (
                  {selected.v.map(fmt).join(", ")})
                </p>
                <p>
                  Distance {fmt(selected.s)} · speed {fmt(selected.speed)}
                </p>
                <small>
                  RK4 · {data.samples.length} samples · forward trace stops at
                  the domain, undefined values, stagnation or the sample limit.
                </small>
              </div>
            </div>
            {commit && (
              <button
                type="button"
                onClick={() => {
                  try {
                    commit(data.action);
                    tell("Phase portrait added to Graph.");
                  } catch (e) {
                    tell(String(e));
                  }
                }}
              >
                Add phase portrait to Graph
              </button>
            )}
            <span role="status">{message}</span>
          </>
        )
      )}
    </>
  );
}
function Speed({
  samples,
  index,
  pick,
}: {
  samples: ReturnType<typeof planarStudy>["samples"];
  index: number;
  pick: (n: number) => void;
}) {
  const extent = samples.at(-1)!.s || 1,
    max = Math.max(...samples.map((s) => s.speed)) || 1;
  const pts = samples.map((s) => [
    10 + (220 * s.s) / extent,
    104 - (92 * s.speed) / max,
  ]);
  return (
    <svg
      viewBox="0 0 240 120"
      aria-label="Linked speed profile"
      role="img"
      onClick={(e) => {
        const m = e.currentTarget.getScreenCTM();
        if (!m) return;
        const { x } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
          m.inverse(),
        );
        pick(
          pts.reduce(
            (best, p, i) =>
              Math.abs(p[0] - x) < Math.abs(pts[best][0] - x) ? i : best,
            0,
          ),
        );
      }}
    >
      <path d="M10 6V104H232" stroke="currentColor" opacity=".4" fill="none" />
      <polyline
        points={pts.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="#169698"
        strokeWidth="2"
      />
      <circle cx={pts[index][0]} cy={pts[index][1]} r="4" fill="#e79436" />
    </svg>
  );
}
