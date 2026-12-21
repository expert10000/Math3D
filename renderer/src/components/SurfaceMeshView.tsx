import { PlaneInspector } from "./PlaneInspector";
import { SectionInspector } from "./SectionInspector";
import { useContext, useMemo, useState } from "react";
import { surfaceMeshStudy } from "@math3d/core";
import { StudyMeshContext } from "../mesh/StudyMeshContext";
import type { OpenCommandSurface } from "./SurfaceCommandView";
import "./SurfaceMeshView.css";

const fmt = (x: number | null) => (x === null ? "—" : Number(x.toPrecision(5)).toString());
export function SurfaceMeshView({ command, onOpen }: { command: string; onOpen?: OpenCommandSurface }) {
  const { levels, document, report, differential } = useMemo(() => surfaceMeshStudy(command), [command]);
  const openMesh = useContext(StudyMeshContext);
  const [step, select] = useState(levels.length - 1);
  const [metric, measure] = useState<"K" | "H">("K");
  const [field, show] = useState<"analytic" | "mesh" | "error">("error");
  const [fraction, probe] = useState([0.5, 0.25]);
  const level = levels[step],
    { cells, side } = level;
  const [i, j] = fraction.map((t) => Math.round(t * (side - 1)));
  const cell = cells[i * side + j];
  const jet = useMemo(() => (cell.status === "pole" ? null : differential(cell.point)), [cell, differential]);
  const mesh = metric === "K" ? "meshK" : "meshH",
    error = metric === "K" ? "errorK" : "errorH";
  const key = field === "analytic" ? metric : field === "mesh" ? mesh : error;
  const limit = Math.max(0, ...cells.map((c) => Math.abs(c[key] ?? 0)));
  const errors = report.summary.map((r) => (metric === "K" ? r.rmseK : r.rmseH));
  const max = Math.max(...errors) || 1;
  const points = errors.map((e, k) => [35 + k * 115, 92 - (74 * e) / max]);
  const move = (x: number, y: number) => probe([x / (side - 1), y / (side - 1)]);
  const g = level.gaussBonnet;
  const reference = report.reference;
  return (
    <section className="surface-mesh-study" aria-label="Surface mesh comparison">
      <PlaneInspector key={command + ":" + side} mesh={level} />
      <h4>Curvature · {report.kind}</h4>
      <div className="sms-row">
        <label>
          Quantity{" "}
          <select value={metric} onChange={(e) => measure(e.target.value === "K" ? "K" : "H")}>
            <option value="K">Gaussian K</option>
            <option value="H">Mean H</option>
          </select>
        </label>
        <label>
          Layer{" "}
          <select value={field} onChange={(e) => show(e.target.value as typeof field)}>
            <option value="analytic">Analytical</option>
            <option value="mesh">Discrete</option>
            <option value="error">Signed error</option>
          </select>
        </label>
      </div>
      <div className="sms-columns">
        <div>
          <svg
            role="img"
            aria-label="Curvature heatmap"
            viewBox={"0 0 " + side + " " + side}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const bin = (x: number) => Math.min(side - 1, Math.max(0, Math.floor(x * side)));
              move(bin((e.clientX - r.left) / r.width), side - 1 - bin((e.clientY - r.top) / r.height));
            }}
          >
            {cells.map((c, k) => {
              const v = c[key],
                s = (v ?? 0) / (limit || 1);
              return (
                <rect
                  key={k}
                  x={Math.floor(k / side)}
                  y={side - 1 - (k % side)}
                  width="1"
                  height="1"
                  fill={
                    v === null
                      ? "#9199a5"
                      : "hsl(" + (s < 0 ? 18 : 193) + " 78% " + (96 - 60 * Math.sqrt(Math.abs(s))) + "%)"
                  }
                />
              );
            })}
            <circle cx={i + 0.5} cy={side - j - 0.5} r=".55" fill="none" stroke="white" strokeWidth=".35" />
            <circle cx={i + 0.5} cy={side - j - 0.5} r=".55" fill="none" stroke="#132432" strokeWidth=".16" />
          </svg>
          <small>
            −{fmt(limit)} <i /> +{fmt(limit)} · gray unavailable
          </small>
          {["u", "v"].map((axis, k) => (
            <label key={axis}>
              {axis} = {fmt(cell.point[k])}
              <input
                aria-label={axis + " sample"}
                type="range"
                min="0"
                max={side - 1}
                value={k ? j : i}
                onChange={(e) => (k ? move(i, +e.target.value) : move(+e.target.value, j))}
              />
            </label>
          ))}
        </div>
        <div>
          <strong>
            {metric} · vertex {cell.vertex}
          </strong>
          <div aria-live="polite" aria-label="Linked curvature probe">
            <p>
              Analytical {fmt(cell[metric])}
              <br />
              Discrete {fmt(cell[mesh])}
              <br />
              Difference {fmt(cell[error])}
            </p>
            <small>
              {cell.status} · {side} × {side} samples
            </small>
          </div>
          <p>
            {level.indices.length / 3} triangles
            <br />
            Area {fmt(level.area)}
            {reference.area !== null && " / exact " + fmt(reference.area)}
            <br />
            {level.volume === null ? (
              "Open surface"
            ) : (
              <>
                Volume {fmt(level.volume)} / exact {fmt(reference.volume)}
              </>
            )}
          </p>
          <small>
            {report.periodic ? "Joined longitude" : "Open chart"} · signed error = discrete − analytical
          </small>
        </div>
      </div>
      <details>
        <summary>Gauss–Bonnet · χ = {g.chi}</summary>
        <p>
          V − E + F = {level.positions.length / 3} − {g.edges} + {level.indices.length / 3}
          <br />
          Interior defect {fmt(g.interior)} + boundary turning {fmt(g.turning)} rad
          <br />
          2πχ = {fmt(g.expected)} · residual {fmt(g.residual)} rad
        </p>
        <small>
          Discrete identity on the indexed mesh · {g.boundaryVertices} boundary vertices. Independent smooth
          ∫K dA ≈ {fmt(g.integral)} (midpoint rule, excludes boundary turning).
        </small>
      </details>
      <SectionInspector jet={jet} level={level} document={document} point={cell.point} />
      <h4>
        {metric} RMSE · {report.common} shared interior probes
      </h4>
      <div style={{ overflowX: "auto" }}>
        <table aria-label="Refinement evidence">
          <thead>
            <tr>
              {["Side", "K RMSE", "p(K)", "H RMSE", "p(H)", "Δ area", "Δ volume"].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.summary.map((r) => (
              <tr key={r.side} style={{ fontWeight: side === r.side ? 700 : 400 }}>
                {[r.side, r.rmseK, r.orderK, r.rmseH, r.orderH, r.areaError, r.volumeError].map((x, i) => (
                  <td key={i}>{fmt(x)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <small>p = log₂(previous RMSE / current RMSE). Δ = mesh − exact. A dash means unavailable.</small>
      </div>
      <svg className="sms-trend" role="img" aria-label="Curvature convergence" viewBox="0 0 300 115">
        <path d="M10 92 H290" stroke="currentColor" opacity=".35" />
        <polyline
          points={points.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="#219ca5"
          strokeWidth="2"
        />
        {points.map(([x, y], k) => (
          <g key={k} onClick={() => select(k)}>
            <circle cx={x} cy={y} r={step === k ? 5 : 3} fill={step === k ? "#df7433" : "#219ca5"} />
            <text x={x} y={y - 8}>
              {fmt(errors[k])}
            </text>
            <text x={x} y="108">
              {levels[k].side}²
            </text>
          </g>
        ))}
      </svg>
      <div className="sms-row">
        {levels.map((l, k) => (
          <button type="button" aria-pressed={step === k} key={k} onClick={() => select(k)}>
            {l.side} × {l.side}
          </button>
        ))}
      </div>
      <div className="sms-row">
        {onOpen && (
          <button
            type="button"
            disabled={cell.status === "pole"}
            onClick={() => onOpen(document, cell.point, "surface")}
          >
            Open probe in Surface
          </button>
        )}
        {openMesh && (
          <button
            type="button"
            onClick={() =>
              openMesh({
                label: report.source + " · " + side + " × " + side,
                positions: level.positions.slice(),
                indices: level.indices.slice(),
                normals: null,
                source: { kind: "bakedFromParam" },
              })
            }
          >
            Open {level.indices.length / 3} triangles in Mesh
          </button>
        )}
      </div>
    </section>
  );
}
