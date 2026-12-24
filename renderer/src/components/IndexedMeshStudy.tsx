import { useMemo, useState } from "react";
import { fieldPolygons } from "../graph2d/fieldClip";
import { meshGeometryFrame } from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import {
  graphRows,
  meshStudyObj,
  selectedPart,
  meshStudyCsv,
  modes,
  saveMeshStudy,
  seriesFor,
  tracesFor,
  type MeshStudy,
  type Mode,
  type Selection,
  type Series,
  type Result,
  type Recipe,
} from "../graph2d/meshStudy";
import { publishStudy, useStudy, type StudyProps } from "./SolidStudyPanel";
import WorkerFactory from "../workers/meshStudyWorker.ts?worker&inline";

function Summary({ result }: { result: Result }) {
  if (result.mode === "Split")
    return (
      <p data-testid="split-report">
        Split at {result.report.level} V · {result.report.parts.map((p) => p.area.toPrecision(7)).join(" + ")}{" "}
        u² · open surfaces · {result.report.excludedFaces} faces excluded
      </p>
    );
  if (result.mode === "Extract")
    return (
      <p data-testid="extract-report">
        Band {result.report.band.id} of {result.report.count} · target{" "}
        {result.report.targetArea.toPrecision(7)} u² · area error {result.report.error.toExponential(2)} u²
      </p>
    );
  if (result.mode === "Mirror")
    return (
      <p data-testid="mirror-report">
        Mirror · signed offset {result.report.offset} u · maximum face area change{" "}
        {result.report.maxError.toExponential(2)} u² · winding reversed
      </p>
    );
  if (result.mode === "Bands") {
    const r = result.report;
    return (
      <>
        <p data-testid="bands-report">
          {r.count} bands · target {r.targetArea.toPrecision(7)} u² · maximum area error{" "}
          {r.maxError.toExponential(2)} u²
        </p>
        <small>
          Start pin 0 V · end pin 1 V. Boundaries belong to the lower band. A band can contain several
          separate patches. {r.excludedFaces} unpinned faces excluded.
        </small>
      </>
    );
  }

  if (result.mode === "AreaProfile") {
    const r = result.report;
    return (
      <>
        <p data-testid="area-profile">
          Surface area {r.total.toPrecision(7)} u² · {r.samples.length} levels · {r.excludedFaces} unpinned
          faces excluded
        </p>
        <small>
          Start pin 0 V · end pin 1 V. The profile spans {r.min.toPrecision(5)} to {r.max.toPrecision(5)} V.{" "}
          {r.flatFaces} constant faces cover {r.flatArea.toPrecision(5)} u². Thresholds include equality.
        </small>
      </>
    );
  }

  if (result.mode === "Contour") {
    const r = result.report;
    return (
      <>
        <p data-testid="contour-report">
          Level {r.level} V · {r.segments.length} segments · length{" "}
          {r.length === null ? "unavailable" : r.length.toPrecision(7) + " u"}
        </p>
        <p>
          {r.components.filter((c) => c.type === "loop").length} loops ·{" "}
          {r.components.filter((c) => c.type === "open").length} open ·{" "}
          {r.components.filter((c) => c.type === "branch").length} branched ·{" "}
          {r.components.filter((c) => c.type === "point").length} isolated points
        </p>
        {r.plateau.length > 0 && (
          <p role="alert">
            {r.plateau.length} faces at the requested level. The level set has area. Counts describe only the
            remaining segments and points.
          </p>
        )}
        <small>
          Start pin 0 V · end pin 1 V · {r.excludedFaces} unpinned faces excluded. Select the segment series
          to inspect source faces.
        </small>
      </>
    );
  }

  if (result.mode === "Distance") {
    const r = result.report;
    return (
      <>
        <p data-testid="mesh-distance">
          Vertex {r.source} → {r.target} ·{" "}
          {r.targetEstimate === null
            ? "Disconnected target"
            : "heat estimate " + r.targetEstimate.toPrecision(7) + " u"}
        </p>
        <p>
          Chord {r.targetChord.toPrecision(7)} u · edge route{" "}
          {r.targetEdge === null ? "unavailable" : r.targetEdge.toPrecision(7) + " u"} · t ={" "}
          {r.time.toPrecision(5)} u²
        </p>
        <p>
          Heat residual {r.heatResidual.toExponential(2)} ({r.heatIterations} iterations) · Poisson residual{" "}
          {r.poissonResidual.toExponential(2)} ({r.poissonIterations} iterations)
        </p>
        <small>
          Approximation. The highlighted route follows edges. {r.outside} estimates outside chord and edge
          bounds. {r.flatFaces} flat faces contribute zero direction. Solver residuals measure the linear
          equations only.
        </small>
      </>
    );
  }
  if (result.mode === "Harmonic") {
    const r = result.report;
    return (
      <>
        <p data-testid="mesh-harmonic">
          Vertex {r.source} at 0 V · vertex {r.target} at 1 V · conductance {r.conductance.toPrecision(6)} S
        </p>
        <p>
          Energy ∑ wᵢⱼ(ΔV)² = {r.energy.toPrecision(6)} · flux imbalance {r.balance.toExponential(2)} A ·{" "}
          {r.iterations} iterations · relative residual {r.relative.toExponential(2)}
        </p>
        <small>
          Unit sheet conductivity. Unpinned components have no assigned potential ({r.unpinned} vertices).{" "}
          {r.negativeWeights} negative weights · {r.overshoot} samples outside the pin range.
        </small>
      </>
    );
  }
  if (result.mode === "Path") {
    const r = result.report;
    return (
      <>
        <p data-testid="mesh-route">
          Vertex {r.source} → {r.target} ·{" "}
          {r.length === null
            ? "No connecting route"
            : r.length.toPrecision(7) + " u along " + (r.path.length - 1) + " edges"}{" "}
          · chord {r.targetChord.toPrecision(7)} u
        </p>
        <small>
          Routes follow triangle edges. A path across face interiors can be shorter. {r.unreachable}{" "}
          unreachable vertices.
        </small>
      </>
    );
  }
  if (result.mode === "Heat") {
    const r = result.report;
    return (
      <>
        <p data-testid="mesh-heat">
          Vertex {r.source} · t = {r.time} · mass {r.total.toPrecision(8)} · squared L² norm{" "}
          {r.energy.toPrecision(6)}
        </p>
        <p>
          {r.zeroCount} zero modes · spectral gap {r.gap.toPrecision(6)} · maximum relative residual{" "}
          {r.maxResidual.toExponential(2)} · orthogonality error {r.orthogonality?.toExponential(2)}
        </p>
        <p>
          Minimum density {r.minimum.toPrecision(5)} · {r.negativeWeights} negative weights.{" "}
          {r.minimum < 0 && "Negative samples are retained."}
        </p>
        <small>
          Zero normal flux. Eigenmodes are mass-normalized. Repeated eigenvalues allow different bases. Use
          the series menu to compare eigenvalues, modes or diffusion over time.
        </small>
      </>
    );
  }
  if (result.mode === "Curvature") {
    const r = result.report;
    return (
      <>
        <p data-testid="mesh-curvature">
          Area {r.area.toPrecision(7)} u² · {r.boundaryVertices} boundary vertices · {r.negativeWeights}{" "}
          negative cotangent weights
        </p>
        <div style={{ maxHeight: 190, overflow: "auto" }}>
          <table aria-label="Gauss–Bonnet check">
            <thead>
              <tr>
                <th>Component</th>
                <th>Interior (rad)</th>
                <th>Boundary (rad)</th>
                <th>2πχ</th>
                <th>Residual</th>
              </tr>
            </thead>
            <tbody>
              {r.checks.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.interior.toPrecision(6)}</td>
                  <td>{c.boundary.toPrecision(6)}</td>
                  <td>{c.expected.toPrecision(6)}</td>
                  <td>{c.residual.toExponential(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          Boundary vertices contribute turning angles. Interior curvature is unavailable there. Mean curvature
          is shown as a magnitude.
        </small>
      </>
    );
  }
  const r = result.report;
  return (
    <>
      <p data-testid="mesh-betti">
        Betti numbers ({r.betti.join(", ")}) over ℤ/2 · χ = {r.chi} · {r.loops.length} boundary loops
      </p>
      <div style={{ overflow: "auto", maxHeight: 200 }}>
        <table aria-label="Surface components">
          <thead>
            <tr>
              <th>Component</th>
              <th>V/E/F</th>
              <th>χ</th>
              <th>Genus</th>
              <th>Boundary loops</th>
              <th>Surface</th>
            </tr>
          </thead>
          <tbody>
            {r.components.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>
                  {c.vertices}/{c.edges}/{c.faces}
                </td>
                <td>{c.chi}</td>
                <td>{c.genus ?? "—"}</td>
                <td>{c.boundaries ?? "—"}</td>
                <td>
                  {!c.manifold
                    ? "Nonmanifold"
                    : !c.orientable
                      ? "Non-orientable"
                      : c.coherent
                        ? "Consistent winding"
                        : "Repairable winding"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.badVertices.length > 0 && (
        <p role="alert">
          Invalid vertex links at {r.badVertices.slice(0, 20).join(", ")}. Genus and loops withheld for
          affected components.
        </p>
      )}
      {r.cyclesCapped && <p>First 64 representatives shown. Counts include all cycles.</p>}
      <small>
        Indexed connectivity only. {r.unusedVertices} unused vertices excluded. Surface intersections are
        checked separately.
      </small>
    </>
  );
}
function BandReadout({ band: b }: { band: Extract<Result, { mode: "Bands" }>["report"]["bands"][number] }) {
  return (
    <p data-testid="band-readout">
      Band {b.id} · {b.id === 1 ? "[" : "("}
      {b.lower.toPrecision(6)}, {b.upper.toPrecision(6)}] V · {b.area.toPrecision(7)} u² · {b.iterations}{" "}
      bisections
    </p>
  );
}
function AreaOverlay({ study, p }: { study: MeshStudy; p: number[][] }) {
  const { result, mesh, selection } = study;
  if (result.mode === "Bands") {
    const r = result.report,
      b = r.bands[selection.point];
    const polygons = fieldPolygons(mesh.indices, p, r, b.upper, b.id === 1 ? undefined : b.lower);
    return (
      <g data-testid="band-overlay" fill="#0d9488" fillOpacity=".6">
        {polygons.map((poly) => (
          <polygon key={poly.face} points={poly.points}>
            <title>
              Band {b.id} · face {poly.face}
            </title>
          </polygon>
        ))}
      </g>
    );
  }
  if (result.mode !== "AreaProfile" || selection.series === 4) return null;
  const r = result.report,
    s = r.samples[selection.point];
  const potential = new Map(r.ids.map((id, i) => [id, r.potential[i]]));
  const polygons =
    selection.series === 3
      ? fieldPolygons(mesh.indices, p, r, s.level).filter((poly) =>
          mesh.indices.slice(3 * poly.face, 3 * poly.face + 3).every((i) => potential.get(i) === s.level),
        )
      : selection.series === 1
        ? fieldPolygons(mesh.indices, p, r, r.max, s.level)
        : fieldPolygons(mesh.indices, p, r, s.level);
  return (
    <g data-testid="area-overlay" fill="#0d9488" fillOpacity=".48">
      {polygons.map((poly) => (
        <polygon key={poly.face} points={poly.points}>
          <title>Face {poly.face}</title>
        </polygon>
      ))}
    </g>
  );
}
function ContourOverlay({
  study,
  p,
  select,
}: {
  study: MeshStudy;
  p: number[][];
  select: (id: number) => void;
}) {
  if (study.result.mode !== "Contour") return null;
  const r = study.result.report;
  const points = r.nodes.map(({ a, b, t }) => p[a].map((x, i) => x + (p[b][i] - x) * t));
  const focused = study.selection.series === 1;
  return (
    <g data-testid="contour-overlay">
      {r.plateau.map((id) => (
        <polygon
          key={id}
          fill="#b254c2"
          opacity=".4"
          points={study.mesh.indices
            .slice(3 * id, 3 * id + 3)
            .map((i) => p[i].join(","))
            .join(" ")}
        />
      ))}
      {r.segments.map(({ from, to, length, faces }, i) => (
        <line
          key={i}
          x1={points[from][0]}
          y1={points[from][1]}
          x2={points[to][0]}
          y2={points[to][1]}
          stroke={focused && study.selection.point === i ? "#dd6323" : "#0284c7"}
          strokeWidth={focused && study.selection.point === i ? 5 : 3}
          onClick={() => {
            if (focused) select(i);
          }}
          style={{ cursor: focused ? "pointer" : "default" }}
        >
          <title>
            Faces {faces.join(", ")} · {length} u
          </title>
        </line>
      ))}
      {r.components
        .filter((c) => c.type === "point")
        .map((c) => (
          <circle
            key={c.nodes[0]}
            cx={points[c.nodes[0]][0]}
            cy={points[c.nodes[0]][1]}
            r={5}
            fill="#0284c7"
          />
        ))}
    </g>
  );
}
function Projection({
  study,
  path,
  series,
  select,
}: {
  study: MeshStudy;
  path: number[];
  series: Series;
  select: (i: number) => void;
}) {
  const field = series.vertex ? series.points : [];
  const max = Math.max(...field.map((f) => Math.abs(f.value ?? 0))) || 1;
  const selected = study.selection.point;
  const color = (value: number | null) =>
    value === null ? "#888" : value === 0 ? "#9ca3af" : value < 0 ? "#2879c8" : "#dd6323";
  const [yaw, rotate] = useState(32);
  const { mesh } = study;
  const part = selectedPart(study);
  const { p, wire, output } = useMemo(() => {
    const { origin, scale } = meshGeometryFrame(
        part
          ? {
              positions: mesh.positions.concat(part.positions),
              indices: mesh.indices.concat(part.indices.map((i) => i + mesh.positions.length / 3)),
            }
          : mesh,
      ),
      a = (yaw * Math.PI) / 180;
    const project = (positions: number[]) =>
      Array.from({ length: positions.length / 3 }, (_, i) => {
        const [x, y, z] = origin.map((lo, k) => (positions[3 * i + k] - lo) / scale - 0.5);
        const u = x * Math.cos(a) - y * Math.sin(a),
          v = x * Math.sin(a) + y * Math.cos(a);
        return [160 + 182 * u, 130 - 150 * (0.65 * z + 0.5 * v)];
      });
    const p = project(mesh.positions),
      output = part ? project(part.positions) : [];
    let wire = "";
    for (let i = 0; i < mesh.indices.length; i += 3)
      wire +=
        "M" +
        mesh.indices
          .slice(i, i + 3)
          .map((k) => p[k].join(","))
          .join("L") +
        "Z";
    return { p, wire, output };
  }, [mesh, yaw, part]);
  return (
    <>
      <svg
        role="img"
        aria-label="Indexed surface study"
        viewBox="0 0 320 260"
        style={{ width: "100%", maxHeight: 270 }}
      >
        {part && (
          <g data-testid="part-overlay">
            {part.sourceFaces.map((face, i) => (
              <polygon
                key={i}
                points={part.indices
                  .slice(3 * i, 3 * i + 3)
                  .map((k) => output[k].join(","))
                  .join(" ")}
                fill={selected === i ? "#db650e" : "#098474"}
                fillOpacity={selected === i ? 0.95 : 0.45}
                stroke="white"
                strokeWidth=".45"
                onClick={() => select(i)}
              >
                <title>
                  Triangle {i} · source face {face}
                </title>
              </polygon>
            ))}
          </g>
        )}
        {study.result.mode === "Mirror" && (
          <g data-testid="mirror-guides" pointerEvents="none">
            {part?.indices.slice(3 * selected, 3 * selected + 3).map((k) => (
              <line
                key={k}
                x1={p[k][0]}
                y1={p[k][1]}
                x2={output[k][0]}
                y2={output[k][1]}
                stroke="#db650e"
                strokeDasharray="3"
              />
            ))}
          </g>
        )}
        <AreaOverlay study={study} p={p} />
        <path d={wire} fill="none" stroke="currentColor" opacity=".28" strokeWidth=".8" />
        {path.length > 0 && (
          <polyline
            data-testid="mesh-trace"
            fill="none"
            stroke="#db650e"
            strokeWidth="3"
            points={path.map((i) => p[i].join(",")).join(" ")}
          />
        )}
        <ContourOverlay study={study} p={p} select={select} />
        {field.map(({ id, value }, i) => (
          <circle
            key={id}
            data-vertex={id}
            cx={p[id][0]}
            cy={p[id][1]}
            r={selected === i ? 6 : 3.5}
            fill={color(value)}
            fillOpacity={value === null ? 0.35 : 0.45 + (0.55 * Math.abs(value)) / max}
            stroke={selected === i ? "currentColor" : "none"}
            strokeWidth={2}
            onClick={() => select(i)}
            style={{ cursor: "pointer" }}
          >
            <title>
              Vertex {id} · {value ?? "unavailable"}
            </title>
          </circle>
        ))}
      </svg>
      {part && (
        <p data-testid="part-face">
          {part.name} · triangle {selected} → source face {part.sourceFaces[selected]} ·{" "}
          {part.sourceFaces.length} triangles · {part.area.toPrecision(7)} u²
        </p>
      )}
      {study.result.mode === "Bands" && <BandReadout band={study.result.report.bands[selected]} />}
      {study.result.mode === "AreaProfile" && !series.vertex && (
        <p data-testid="area-level">
          Level {study.result.report.samples[selected].level.toPrecision(6)} V · shaded area{" "}
          {(
            (series.points[selected].value ?? 0) *
            (study.selection.series === 2 ? study.result.report.total : 1)
          ).toPrecision(7)}{" "}
          u²
        </p>
      )}
      {study.result.mode === "Contour" && study.selection.series === 1 && (
        <p data-testid="contour-face">
          Segment {selected} · faces {study.result.report.segments[selected].faces.join(", ")}
        </p>
      )}
      {field.length > 0 && (
        <p data-testid="vertex-readout">
          Vertex {field[selected].id} · {field[selected].value ?? "unavailable"} {series.unit} · blue negative
          / orange positive / gray zero or unavailable
        </p>
      )}
      <label>
        Study rotation{" "}
        <input type="range" value={yaw} min="-180" max="180" onChange={(e) => rotate(+e.target.value)} />
        {yaw}°
      </label>
    </>
  );
}
function Plot({ series, index, select }: { series: Series; index: number; select: (i: number) => void }) {
  const points = series.points,
    values = points.flatMap((s) => (s.value === null ? [] : [s.value]));
  const lo = Math.min(0, ...values),
    hi = Math.max(0, ...values);
  const y = (v: number) => 90 - (80 * (v - lo)) / (hi - lo || 1);
  const x = (i: number) => 10 + (280 * i) / Math.max(1, points.length - 1);
  const selected = points[index];
  return (
    <>
      <svg
        viewBox="0 0 300 100"
        aria-label={series.label}
        role="img"
        style={{ width: "100%", maxHeight: 150 }}
      >
        <line x1="5" x2="295" y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".4" />
        {points.map((s, i) =>
          s.value === null ? null : (
            <circle
              key={s.id}
              cx={x(i)}
              cy={y(s.value)}
              r={index === i ? 5 : 3}
              fill={index === i ? "#db650e" : "#0d9488"}
              onClick={() => select(i)}
              style={{ cursor: "pointer" }}
            >
              <title>
                {s.id} · {s.value}
              </title>
            </circle>
          ),
        )}
      </svg>
      <label>
        Study sample{" "}
        <input
          type="range"
          min={0}
          max={points.length - 1}
          value={index}
          onChange={(e) => select(+e.target.value)}
        />
      </label>
      <p data-testid="mesh-sample">
        {series.label} · {selected.id} → {selected.value ?? "unavailable"} {series.unit}
      </p>
    </>
  );
}
export function IndexedMeshStudy({ source, locked, commit }: StudyProps) {
  const { study, set, busy, reset, stop, start, message, tell, attempt } = useStudy<MeshStudy>(source);
  const [mode, choose] = useState<Mode>("Topology");
  const [impulse, sourceId] = useState("0"),
    [time, setTime] = useState("0.25");
  const [from, setFrom] = useState("0"),
    [to, setTo] = useState("1");
  const [factor, setFactor] = useState("1");
  const [level, setContour] = useState("0.5");
  const [intervals, setAreaProfile] = useState("16");
  const [band, setBand] = useState("1");
  const [plane, setPlane] = useState(["1", "0", "0", "0"]);
  const [count, setBands] = useState("4");
  const vertexPair = { source: from === "" ? NaN : Number(from), target: to === "" ? NaN : Number(to) };
  const readNumber = (v: string) => (v === "" ? NaN : Number(v));
  function recipe(): Recipe {
    switch (mode) {
      case "Mirror":
        return { mode, plane: plane.map(readNumber) };
      case "Extract":
        return { mode, ...vertexPair, count: readNumber(count), band: readNumber(band) };
      case "Split":
      case "Contour":
        return { mode, ...vertexPair, level: readNumber(level) };
      case "AreaProfile":
        return { mode, ...vertexPair, intervals: readNumber(intervals) };
      case "Bands":
        return { mode, ...vertexPair, count: readNumber(count) };
      case "Distance":
        return { mode, ...vertexPair, factor: readNumber(factor) };
      case "Path":
      case "Harmonic":
        return { mode, ...vertexPair };
      case "Heat":
        return { mode, source: readNumber(impulse), time: readNumber(time) };
      default:
        return { mode };
    }
  }
  const run = (file?: File) =>
    start(
      () => new WorkerFactory(),
      {
        source,
        locked,
        file,
        recipe: recipe(),
      },
      (v) => {
        choose(v.recipe.mode);
        if (v.recipe.mode === "Mirror") setPlane(v.recipe.plane.map(String));
        if (v.recipe.mode === "Extract") setBand(String(v.recipe.band));
        if (v.recipe.mode === "Bands" || v.recipe.mode === "Extract") setBands(String(v.recipe.count));
        if (v.recipe.mode === "AreaProfile") setAreaProfile(String(v.recipe.intervals));
        if (v.recipe.mode === "Contour" || v.recipe.mode === "Split") setContour(String(v.recipe.level));
        if (v.recipe.mode === "Distance") setFactor(String(v.recipe.factor));
        if ("target" in v.recipe) {
          setFrom(String(v.recipe.source));
          setTo(String(v.recipe.target));
        }
        if (v.recipe.mode === "Heat") {
          sourceId(String(v.recipe.source));
          setTime(String(v.recipe.time));
        }
        tell(file ? "Archive recomputed. Run again to use the current mesh." : "Current source measured");
      },
    );
  const series = useMemo(() => (study ? seriesFor(study.result) : []), [study?.result]);
  const traces = useMemo(() => (study ? tracesFor(study.result) : []), [study?.result]);
  const s = study?.selection,
    current = series[s?.series ?? 0],
    path = traces[s?.trace ?? 0]?.path;
  const update = (patch: Partial<Selection>) => {
    if (study) set({ ...study, selection: { ...study.selection, ...patch } });
  };
  const select = (point: number) => update({ point });
  return (
    <details>
      <summary>Indexed mesh studies</summary>
      <section aria-label="Indexed mesh studies">
        <label>
          Study method{" "}
          <select
            aria-label="Indexed study method"
            value={mode}
            disabled={busy}
            onChange={(e) => {
              reset();
              choose(e.target.value as Mode);
            }}
          >
            {modes.map((m) => (
              <option key={m} value={m}>
                {m === "AreaProfile" ? "Area profile" : m}
              </option>
            ))}
          </select>
        </label>
        {mode === "Mirror" && (
          <fieldset disabled={busy}>
            <legend>Mirror plane · n · p = d after normalizing n</legend>
            {["Normal X", "Normal Y", "Normal Z", "Signed offset"].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  type="number"
                  step="any"
                  value={plane[i]}
                  onChange={(e) => {
                    reset();
                    setPlane(plane.map((v, k) => (i === k ? e.target.value : v)));
                  }}
                />
              </label>
            ))}
          </fieldset>
        )}
        {(mode === "Path" ||
          mode === "Split" ||
          mode === "Extract" ||
          mode === "Harmonic" ||
          mode === "Distance" ||
          mode === "AreaProfile" ||
          mode === "Bands" ||
          mode === "Contour") && (
          <fieldset disabled={busy}>
            <legend>
              {mode === "Harmonic" ? "Start at 0 V · end at 1 V" : "Endpoints · zero-based vertex IDs"}
            </legend>
            {mode === "Extract" && (
              <label>
                Band to extract
                <input
                  type="number"
                  min={1}
                  max={count}
                  value={band}
                  onChange={(e) => {
                    reset();
                    setBand(e.target.value);
                  }}
                />
              </label>
            )}
            {(mode === "Bands" || mode === "Extract") && (
              <label>
                Number of bands{" "}
                <input
                  type="number"
                  min="2"
                  max="32"
                  step="1"
                  value={count}
                  onChange={(e) => {
                    reset();
                    setBands(e.target.value);
                  }}
                />
              </label>
            )}
            {mode === "AreaProfile" && (
              <label>
                Profile intervals{" "}
                <input
                  type="number"
                  min="2"
                  max="128"
                  step="1"
                  value={intervals}
                  onChange={(e) => {
                    reset();
                    setAreaProfile(e.target.value);
                  }}
                />
              </label>
            )}
            {(mode === "Contour" || mode === "Split") && (
              <label>
                Contour level (V){" "}
                <input
                  type="number"
                  step="any"
                  value={level}
                  onChange={(e) => {
                    reset();
                    setContour(e.target.value);
                  }}
                />
              </label>
            )}
            {mode === "Distance" && (
              <label>
                Heat time factor{" "}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={factor}
                  onChange={(e) => {
                    reset();
                    setFactor(e.target.value);
                  }}
                />
                <small>Time = factor × mean edge length squared</small>
              </label>
            )}
            <label>
              Start vertex{" "}
              <input
                type="number"
                min="0"
                step="1"
                value={from}
                onChange={(e) => {
                  reset();
                  setFrom(e.target.value);
                }}
              />
            </label>
            <label>
              End vertex{" "}
              <input
                type="number"
                min="0"
                step="1"
                value={to}
                onChange={(e) => {
                  reset();
                  setTo(e.target.value);
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                reset();
                setFrom(to);
                setTo(from);
              }}
            >
              Swap endpoints
            </button>
          </fieldset>
        )}
        {mode === "Heat" && (
          <fieldset disabled={busy}>
            <legend>Unit heat impulse · up to 64 used vertices</legend>
            <label>
              Heat source vertex{" "}
              <input
                type="number"
                min="0"
                step="1"
                value={impulse}
                onChange={(e) => {
                  reset();
                  sourceId(e.target.value);
                }}
              />
            </label>
            <label>
              Diffusion time{" "}
              <input
                type="number"
                min="0"
                step="any"
                value={time}
                onChange={(e) => {
                  reset();
                  setTime(e.target.value);
                }}
              />
            </label>
          </fieldset>
        )}
        <button type="button" disabled={busy} onClick={() => run()}>
          Run mesh study
        </button>
        {busy && (
          <button type="button" onClick={stop}>
            Cancel mesh study
          </button>
        )}
        <label>
          Reopen indexed study{" "}
          <input
            type="file"
            accept=".json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run(f);
              e.target.value = "";
            }}
          />
        </label>
        <p role="status">{message}</p>
        {study && s && (
          <>
            <Summary result={study.result} />
            <small>Source {study.result.report.meshChecksum.slice(-12)} · local coordinates</small>
            {traces.length > 1 && (
              <label>
                Edge path{" "}
                <select
                  aria-label="Mesh edge path"
                  value={s.trace}
                  onChange={(e) => update({ trace: +e.target.value })}
                >
                  {traces.map((t, i) => (
                    <option key={i} value={i}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Projection study={study} path={path} series={current} select={select} />
            {path.length > 0 && (
              <p data-testid="mesh-path" style={{ maxHeight: 90, overflow: "auto" }}>
                Vertices {path.join(" → ")}
              </p>
            )}
            <label>
              Graph series{" "}
              <select
                aria-label="Mesh study series"
                value={s.series}
                onChange={(e) => update({ series: +e.target.value, point: 0 })}
              >
                {series.map((t, i) => (
                  <option key={i} value={i}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {selectedPart(study) && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  attempt(() => planeDownload("mesh-study.obj", meshStudyObj(study), "text/plain"))
                }
              >
                Download selected surface OBJ
              </button>
            )}
            <Plot series={current} index={s.point} select={select} />
            {commit && (
              <button
                type="button"
                disabled={busy || current.points.some((p) => p.value === null)}
                onClick={() =>
                  attempt(() => {
                    publishStudy(
                      commit,
                      current.label + " · " + study.result.report.meshChecksum.slice(-8),
                      graphRows(current),
                    );
                    tell("Mesh study added to Graph");
                  })
                }
              >
                Plot mesh study in Graph
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => planeDownload("mesh-study.csv", meshStudyCsv(study), "text/csv")}
            >
              Download mesh study CSV
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => attempt(() => planeDownload("mesh-study.json", saveMeshStudy(study)))}
            >
              Save indexed study
            </button>
          </>
        )}
      </section>
    </details>
  );
}
