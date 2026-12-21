import { SectionPaths } from "../components/SectionPaths";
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
      return traceSections(f, g, bound, 32, undefined, value.driver);
    } catch (e) {
      return String(e);
    }
  }, [f, g, bound, value.driver]);
  return (
    <section aria-label="Height field sections">
      {value.driver && (
        <p>
          Envelope driver · {value.driver.min} ≤ x ≤ {value.driver.max}{" "}
          <button
            type="button"
            onClick={() => change({ kind: "fields", f, g, bound })}
          >
            Remove driver bounds
          </button>
        </p>
      )}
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
          <SectionPaths
            paths={result.paths}
            bound={bound}
            probe={value.probe}
            onProbe={(probe) => change({ ...value, probe })}
          />
          <p>
            {result.unresolved} unresolved observations ·{" "}
            {result.isolatedCandidates} isolated candidates
          </p>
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
