import { ringSection, continueRing } from "@math3d/core";
import { fmt } from "./SectionInspectors";
export type Cut = {
  R: number;
  r: number;
  h: number;
  angle: number;
  branch: number;
};
export const initialCut: Cut = { R: 3, r: 1, h: 0.6, angle: 32, branch: 0 };
const tau = 2 * Math.PI;
const angles = Array.from({ length: 81 }, (_, i) => (i * tau) / 80);
const round = (x: number) => Math.round(x * 100) / 100;
export function RingViews({
  cut,
  change,
}: {
  cut: Cut;
  change: (p: Cut) => void;
}) {
  const { R, r, h, angle, branch } = cut;
  const { radii, kind } = ringSection(R, r, h);
  const scale = 84 / (R + r),
    theta = (angle * tau) / 360;
  const radius = radii[branch] ?? radii[0];
  const xyz = (q: number, t: number) => [q * Math.cos(t), q * Math.sin(t), h];
  const xy = (q: number, t: number, z: number, top: boolean) => {
    const [x, y] = xyz(q, t);
    return [100 + scale * x, 100 - scale * (top ? y : 0.4 * y + 0.9165 * z)];
  };
  const line = (q: number, z: number, top = false) =>
    angles.map((t) => xy(q, t, z, top).join(",")).join(" ");
  const setHeight = (v: number) =>
    change({ ...cut, h: round(Math.min(1.4 * r, Math.max(-1.4 * r, v))) });
  const sweep = continueRing(R, r, 80);
  return (
    <>
      <div className="cut-controls">
        {(["R", "r", "h", "angle"] as const).map((k) => {
          const [min, max, step] = {
            R: [r + 0.1, 10, 0.1],
            r: [0.1, Math.min(4, R - 0.1), 0.1],
            h: [-1.4 * r, 1.4 * r, 0.01],
            angle: [0, 360, 1],
          }[k];
          return (
            <label key={k}>
              {{ R: "Major R", r: "Tube r", h: "Plane h", angle: "Azimuth" }[k]}{" "}
              <b>{cut[k]}</b>
              <input
                aria-label={"Section " + k}
                type="range"
                min={min}
                max={max}
                step={step}
                value={cut[k]}
                onChange={(e) => {
                  const v = +e.target.value;
                  change({
                    ...cut,
                    [k]: v,
                    ...(k === "r"
                      ? { h: round(Math.max(-1.4 * v, Math.min(h, 1.4 * v))) }
                      : {}),
                  });
                }}
              />
            </label>
          );
        })}
      </div>
      <div className="cut-pair">
        {[false, true].map((top) => {
          const move = (e: React.PointerEvent<SVGSVGElement>) => {
            const svg = e.currentTarget,
              ctm = svg.getScreenCTM();
            if (!ctm) return;
            const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              ctm.inverse(),
            );
            if (top) {
              const d = Math.hypot(x - 100, 100 - y) / scale;
              change({
                ...cut,
                angle: Math.round(
                  ((Math.atan2(100 - y, x - 100) / tau) * 360 + 360) % 360,
                ),
                branch: d > R ? 1 : 0,
              });
            } else setHeight((100 - y) / (scale * 0.9165));
          };
          const pt = radius === undefined ? null : xy(radius, theta, h, top);
          return (
            <figure key={String(top)}>
              <figcaption>
                {top ? "XY · pick a point" : "3D · drag the plane"}
              </figcaption>
              <svg
                viewBox="0 0 200 200"
                aria-label={top ? "XY cut" : "Torus plane"}
                style={{
                  touchAction: "none",
                  cursor: top ? "crosshair" : "ns-resize",
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  move(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
                }}
              >
                <path
                  d="M6 100H194 M100 6V194"
                  stroke="#8392a6"
                  strokeDasharray="2 3"
                  strokeWidth=".6"
                />
                {!top && (
                  <g
                    stroke="#6593a8"
                    strokeWidth=".65"
                    opacity=".6"
                    fill="none"
                  >
                    {angles
                      .filter((_, i) => i % 5 === 0)
                      .map((t) => (
                        <polyline
                          key={t}
                          points={line(R + r * Math.cos(t), r * Math.sin(t))}
                        />
                      ))}
                    {angles
                      .filter((_, i) => i % 4 === 0)
                      .map((t) => (
                        <polyline
                          key={t}
                          points={sweep.samples
                            .map((p) => xy(p.rho, t, p.h, false).join(","))
                            .join(" ")}
                        />
                      ))}
                    <polygon
                      points={[
                        [10, 0],
                        [42, -29],
                        [190, 0],
                        [158, 29],
                      ]
                        .map(([x, y]) =>
                          [x, y + 100 - h * 0.9165 * scale].join(","),
                        )
                        .join(" ")}
                      fill="#00a294"
                      opacity=".36"
                    />
                  </g>
                )}
                {radii.map((q, i) => (
                  <polyline
                    key={i}
                    points={line(q, h, top)}
                    fill="none"
                    stroke={i ? "#307acc" : "#09887d"}
                    strokeWidth={q === radius ? 2.6 : 1.5}
                  />
                ))}
                {pt && (
                  <circle
                    cx={pt[0]}
                    cy={pt[1]}
                    r="3.6"
                    fill="#f89621"
                    stroke="#fff"
                  />
                )}
              </svg>
            </figure>
          );
        })}
      </div>
      <p data-testid="cut-result">
        <strong>{kind}</strong> · h = {h} · folds at ±{r}{" "}
        {radii.map((q, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={q === radius}
            onClick={() => change({ ...cut, branch: i })}
          >
            ρ = {fmt(q)}
          </button>
        ))}
      </p>
      {radius !== undefined && (
        <p>Probe ({xyz(radius, theta).map(fmt).join(", ")})</p>
      )}
    </>
  );
}
