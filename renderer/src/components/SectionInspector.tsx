import {PathInspector} from "./PathInspector"
import { useState } from "react";
import { meshSection, type surfaceMeshStudy } from "@math3d/core";
type Study = ReturnType<typeof surfaceMeshStudy>;
type Jet = ReturnType<Study["differential"]>;
const fmt = (n: number | null) => (n === null ? "—" : Number(n.toPrecision(5)).toString());
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
export function SectionInspector({ jet, level, document, point }: { document:Study["document"];point:readonly [number,number];jet: Jet | null; level: Study["levels"][number] }) {
  const [angle, turn] = useState(0);
  const frame = jet?.metric.tangentFrame;
  if (!jet || !frame) return <p>Regular tangent frame unavailable here.</p>;
  const { principalDirections: lines, k1, k2, directionStatus } = jet.curvature;
  const bearings = lines?.map(
    (d) => (Math.atan2(dot(d, frame.tangentV), dot(d, frame.tangentU)) * 180) / Math.PI,
  );
  const cut = meshSection(jet, (angle * Math.PI) / 180);
  return (
    <section aria-label="Principal frame">
      <h4>Principal directions · tangent plane</h4>
      <div className="sms-columns">
        <svg role="img" aria-label="Principal lines and selected tangent" viewBox="-85 -80 170 160">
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
              <path d="M-61 0H61" stroke={i ? "#ce6526" : "#09959f"} strokeWidth={3} />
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
      {cut && jet.diff.position && (
        <div aria-label="Normal section">
          <h4>Normal section · κₙ = {fmt(cut.kn)}</h4>
          <Slice level={level} center={jet.diff.position} n={frame.normal} t={cut.tangent} kn={cut.kn} />
          <small>
            Teal · mesh intersection with the normal plane. Orange · local quadratic section. Equal axis
            scales.
          </small>
          <p>
            Section κg = 0 · straight UV line κg = {fmt(cut.kg)}
            <br />
            Initial UV velocity ({cut.velocity.map(fmt).join(", ")})
          </p>
        </div>
      )}
      <PathInspector key={JSON.stringify([document.identity.structuralHash,point,angle])} document={document} point={point} angle={angle*Math.PI/180} />
    </section>
  );
}
function Slice({
  level,
  center,
  n,
  t,
  kn,
}: {
  level: Study["levels"][number];
  center: readonly number[];
  n: readonly number[];
  t: number[];
  kn: number;
}) {
  const { positions: p, indices: f } = level;
  const lateral = n.map((_, i) => n[(i + 1) % 3] * t[(i + 2) % 3] - n[(i + 2) % 3] * t[(i + 1) % 3]);
  let span = 0;
  const pts = Array.from({ length: p.length / 3 }, (_, k) => {
    const v = center.map((a, i) => p[k * 3 + i] - a);
    span = Math.max(span, Math.hypot(...v));
    return [dot(v, t), dot(v, n), dot(v, lateral)];
  });
  const scale = 240 / span;
  let d = "";
  for (let i = 0; i < f.length; i += 3) {
    const hits: number[][] = [];
    for (let j = 0; j < 3; j++) {
      const a = pts[f[i + j]],
        b = pts[f[i + ((j + 1) % 3)]];
      if (a[2] === 0) hits.push(a);
      else if (a[2] * b[2] < 0) hits.push([0, 1].map((k) => a[k] + ((b[k] - a[k]) * a[2]) / (a[2] - b[2])));
    }
    if (hits.length === 2) d += "M" + hits.map((q) => [scale * q[0], -scale * q[1]].join(",")).join("L");
  }
  const r = Math.min(65, scale / (Math.abs(kn) || 1e-30));
  return (
    <svg role="img" aria-label="Mesh normal plane cut" viewBox="-145 -76 290 152">
      <path d="M-145 0H145M0 -76V76" stroke="currentColor" opacity=".3" />
      <path d={d} fill="none" stroke="#0796a7" strokeWidth="2" />
      <path
        d={`M${-r} ${(-kn * r * r) / (2 * scale)} Q0 ${(kn * r * r) / (2 * scale)} ${r} ${(-kn * r * r) / (2 * scale)}`}
        stroke="#df7433"
        fill="none"
        strokeDasharray="4 2"
        strokeWidth="2"
      />
      <circle r="3" fill="currentColor" />
      <text x="135" y="-6">
        T
      </text>
      <text x="10" y="-62">
        N
      </text>
    </svg>
  );
}
