import { useState } from "react";
import { type surfaceMeshStudy } from "@math3d/core";
type Study = ReturnType<typeof surfaceMeshStudy>;
type Jet = ReturnType<Study["differential"]>;
const fmt = (n: number | null) =>
  n === null ? "—" : Number(n.toPrecision(5)).toString();
const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((s, x, i) => s + x * b[i], 0);
export function SectionInspector({ jet }: { jet: Jet | null }) {
  const [angle, turn] = useState(0);
  const frame = jet?.metric.tangentFrame;
  if (!jet || !frame) return <p>Regular tangent frame unavailable here.</p>;
  const { principalDirections: lines, k1, k2, directionStatus } = jet.curvature;
  const bearings = lines?.map(
    (d) =>
      (Math.atan2(dot(d, frame.tangentV), dot(d, frame.tangentU)) * 180) /
      Math.PI,
  );
  return (
    <section aria-label="Principal frame">
      <h4>Principal directions · tangent plane</h4>
      <div className="sms-columns">
        <svg
          role="img"
          aria-label="Principal lines and selected tangent"
          viewBox="-85 -80 170 160"
        >
          <circle r="63" stroke="currentColor" opacity=".3" fill="none" />
          <path d="M-65 0H65 M0 -65V65" stroke="currentColor" opacity=".35" />
          <text x="74" y="4">
            e₁
          </text>
          <text x="0" y="-68">
            e₂
          </text>
          {bearings?.map((t, i) => (
            <g key={i} transform={"rotate(" + -t + ")"}>
              <path
                d="M-61 0H61"
                stroke={i ? "#ce6526" : "#09959f"}
                strokeWidth={3}
              />
              <circle cx="55" r="4" fill={i ? "#ce6526" : "#09959f"} />
            </g>
          ))}
          <path
            d="M0 0 H54 M46 -4L54 0 46 4"
            transform={"rotate(" + -angle + ")"}
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
          />
        </svg>
        <div>
          {[k1, k2].map((k, i) => (
            <p key={i}>
              κ{i + 1} = {fmt(k)}
              <br />
              {lines && bearings && (
                <>
                  <small>({lines[i].map(fmt).join(", ")})</small>
                  <br />
                  <button type="button" onClick={() => turn(bearings[i])}>
                    Align κ{i + 1}
                  </button>
                </>
              )}
            </p>
          ))}
          {!lines && (
            <small>
              {directionStatus === "umbilic"
                ? "Umbilic · no unique principal lines"
                : "Principal lines unavailable"}
            </small>
          )}
        </div>
      </div>
      <label>
        Direction from e₁ · {fmt(angle)}°
        <input
          aria-label="Tangent angle"
          type="range"
          min="-180"
          max="180"
          step="any"
          value={angle}
          onChange={(e) => turn(+e.target.value)}
        />
      </label>
    </section>
  );
}
