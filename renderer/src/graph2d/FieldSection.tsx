import { useMemo } from "react";
import { traceSections } from "@math3d/core";
import type { CutSource } from "./linkedSections";
export type Fields = Extract<CutSource, { kind: "fields" }>;
export const fieldExample: Fields = {
  kind: "fields",
  f: "x^2+y^2",
  g: "1",
  bound: 2,
};
export function FieldSection({
  value,
  change,
}: {
  value: Fields;
  change: (v: Fields) => void;
}) {
  const { f, g, bound } = value;
  const result = useMemo(() => {
    try {
      return traceSections(f, g, bound, 32);
    } catch (e) {
      return String(e);
    }
  }, [f, g, bound]);
  return (
    <section aria-label="Height field sections">
      <div className="cut-controls">
        <label>
          First height
          <input
            maxLength={100}
            value={f}
            onChange={(e) => change({ ...value, f: e.target.value })}
          />
        </label>
        <label>
          Second height
          <input
            maxLength={100}
            value={g}
            onChange={(e) => change({ ...value, g: e.target.value })}
          />
        </label>
        <label>
          Half-width
          <input
            type="number"
            min=".1"
            max="1000"
            value={bound}
            onChange={(e) => change({ ...value, bound: +e.target.value })}
          />
        </label>
        <label>
          Level z
          <input
            type="range"
            min={-4}
            max={4}
            step={0.05}
            value={Number.isFinite(+g) ? +g : 0}
            onChange={(e) => change({ ...value, g: e.target.value })}
          />
        </label>
      </div>
      <p>
        Enter a constant for a level set or a second function of x and y for a
        surface intersection.
      </p>
      {typeof result === "string" ? (
        <p role="alert">{result}</p>
      ) : (
        <>
          <div className="cut-pair">
            {[false, true].map((tilt) => {
              const zmax = Math.max(
                1,
                ...result.segments.flat().map((p) => Math.abs(p[2])),
              );
              const project = ([x, y, z]: number[]) =>
                [
                  100 + (x * 88) / bound,
                  100 -
                    (tilt
                      ? (y * 38) / bound + (z * 50) / zmax
                      : (y * 88) / bound),
                ].join(" ");
              return (
                <figure key={String(tilt)}>
                  <figcaption>
                    {tilt ? "XZ oblique · scaled z" : "XY contours"}
                  </figcaption>
                  <svg
                    viewBox="0 0 200 200"
                    aria-label={tilt ? "Lifted intersection" : "Level curves"}
                  >
                    <path
                      d="M6 100H194 M100 6V194"
                      stroke="#8392a6"
                      strokeWidth=".6"
                    />
                    <path
                      d={result.segments
                        .map(([a, b]) => "M" + project(a) + " L" + project(b))
                        .join(" ")}
                      fill="none"
                      stroke="#09887d"
                      strokeLinecap="round"
                      strokeWidth={1.8}
                    />
                  </svg>
                </figure>
              );
            })}
          </div>
          <p>
            {result.segments.length} segments · {result.missing} missing
            triangles · {result.flat} coincident · {result.rejected} rejected
            crossings · max endpoint residual{" "}
            {result.maxResidual.toExponential(2)}
          </p>
          <small>
            32 × 32 grid. Isolated tangencies or smaller components may be
            missed.
          </small>
        </>
      )}
    </section>
  );
}
