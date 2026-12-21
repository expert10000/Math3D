import { useMemo, useState } from "react";
import {
  ringTriangleMesh,
  torusMeshOBJ,
  torusMeshCommand,
  torusMeshSides,
  type TorusMeshStudy,
} from "@math3d/core";

type Insert = (source: string) => void;
export function MeshStudyDraft({ R, r, insert }: { R: number; r: number; insert: Insert }) {
  const [n, setN] = useState(16);
  let source: string;
  try {
    source = torusMeshCommand(R, r, n);
  } catch (err) {
    return <p>Mesh study unavailable. {String(err)}</p>;
  }
  return (
    <div>
      <label>
        Segments per axis{" "}
        <select value={n} onChange={(e) => setN(Number(e.target.value))}>
          {torusMeshSides.map((k) => (
            <option key={k} value={k}>
              {k} · {2 * k * k} triangles
            </option>
          ))}
        </select>
      </label>{" "}
      <button type="button" onClick={() => insert(source)}>
        Edit mesh study command
      </button>
    </div>
  );
}
function wireframe(mesh: ReturnType<typeof ringTriangleMesh>, extent: number, angle: number) {
  const tilt = (angle * Math.PI) / 180,
    scale = 140 / extent;
  const points: string[] = [];
  const { positions: p, indices: t } = mesh;
  for (let i = 0; i < p.length; i += 3) {
    const x = (p[i] - p[i + 1]) * Math.SQRT1_2,
      y = (p[i] + p[i + 1]) * Math.SQRT1_2;
    points.push(
      (x * scale).toFixed(2) + "," + ((y * Math.sin(tilt) - p[i + 2] * Math.cos(tilt)) * scale).toFixed(2),
    );
  }
  // Draw each shared edge just once, including the diagonals.
  let path = "";
  for (let i = 0; i < t.length; i++) {
    const a = t[i],
      b = t[i - (i % 3) + ((i + 1) % 3)];
    if (a < b) path += "M" + points[a] + "L" + points[b];
  }
  return path;
}
function download(name: string, content: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
const fmt = (x: number | null) => (x === null ? "Unavailable" : String(Number(x.toPrecision(7))));
export function TorusMeshView({ study }: { study: TorusMeshStudy }) {
  const [level, choose] = useState(study.levels.length - 1),
    [angle, tilt] = useState(30);
  const { R, r, reference, levels } = study,
    row = levels[level],
    n = row.n;
  const mesh = useMemo(() => ringTriangleMesh(R, r, n), [R, r, n]);
  const path = useMemo(() => wireframe(mesh, R + r, angle), [mesh, R, r, angle]);
  const measures = [
    ["area", "Area (u²)"],
    ["volume", "Volume (u³)"],
    ["outerK", "Outer K (u⁻²)"],
    ["innerK", "Inner K (u⁻²)"],
  ] as const;
  return (
    <section aria-label="Ring mesh comparison">
      <h4>
        Triangulated ring · R = {R}, r = {r}
      </h4>
      <label>
        Mesh refinement{" "}
        <select value={level} onChange={(e) => choose(Number(e.target.value))}>
          {levels.map((l, i) => (
            <option key={l.n} value={i}>
              {l.n} × {l.n}
            </option>
          ))}
        </select>
      </label>
      <svg
        viewBox="-150 -150 300 300"
        role="img"
        aria-label="Transparent triangle wireframe"
        style={{ width: "100%", maxWidth: 380, display: "block" }}
      >
        <path d={path} fill="none" stroke="currentColor" strokeWidth={n > 32 ? 0.35 : 0.65} opacity=".7" />
      </svg>
      <label>
        Mesh tilt · {angle}°{" "}
        <input type="range" min="0" max="90" value={angle} onChange={(e) => tilt(Number(e.target.value))} />
      </label>
      <p aria-live="polite">
        {row.vertices} vertices · {row.edges} edges · {row.faces} faces · χ = {row.chi}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Triangles</th>
              <th>Smooth</th>
            </tr>
          </thead>
          <tbody>
            {measures.map(([k, label]) => (
              <tr key={k}>
                <th scope="row">{label}</th>
                <td>{fmt(row[k])}</td>
                <td>{fmt(reference[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Relative error · area {fmt(100 * row.relativeAreaError)}% · volume{" "}
        {fmt(100 * row.relativeVolumeError)}%
      </p>
      <p>
        Curvature coverage {row.validVertices}/{row.vertices} · ∫K dA ≈ {fmt(row.gaussian)} · Gauss–Bonnet
        residual {fmt(row.gaussBonnetError)}
      </p>
      <small>
        The wireframe includes back edges. K uses vertex angle defects and barycentric areas. The residual
        compares the integral with 2πχ.
      </small>
      <div>
        <button type="button" onClick={() => download("ring-" + n + ".obj", torusMeshOBJ(R, r, n))}>
          Download selected OBJ
        </button>{" "}
        <button
          type="button"
          onClick={() => download("ring-study.json", JSON.stringify({ study, selectedSegments: n }, null, 2))}
        >
          Download mesh study
        </button>
      </div>
    </section>
  );
}
