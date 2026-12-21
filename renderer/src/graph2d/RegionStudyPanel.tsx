import {GreenPanel} from "./GreenPanel"
import { labelCells, traceLoops } from "./regionTopology";
import { regionOps, type Combination } from "./regionBoolean";
import { useContext, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StudyMeshContext } from "../mesh/StudyMeshContext";
import { boundImplicitArea } from "./implicitArea";
import {
  integrateRegion,
  extrudeRegion,
  reopenRegion,
  saveRegion,
  type Region,
  type Extrusion,
} from "./regionStudy";
const fmt = (x: number) => Number(x.toPrecision(7)).toString();
const pair = (p: number[]) => "(" + p.map(fmt).join(", ") + ")";

function RegionReview({
  region,
  initial,
  initialEdge = 0,
}: {
  region: Region;
  initial?: Extrusion;
  initialEdge?: number;
}) {
  const send = useContext(StudyMeshContext);
  const [height, edit] = useState(String(initial?.report.height ?? 2));
  const [edge, select] = useState(initialEdge);
  const [mesh, show] = useState(initial);
  const [error, warn] = useState("");
  const { summary, measures: m, world, edges, reference, sign, grid } = region;
  const box = summary.window,
    bounds = region.areaBounds,
    w = box.xmax - box.xmin,
    h = box.ymax - box.ymin;
  const cells = useMemo(() => labelCells(region), [region]);
  const loops = useMemo(() => traceLoops(region, cells), [region, cells]);
  const ring = loops.find((l) => l.path.includes(edge));
  const part = ring && cells.parts[ring.component - 1];
  const line = edges[edge];
  const paths = useMemo(
    () =>
      [false, true].map((clipped) =>
        edges
          .filter((e) => e.clipped === clipped)
          .map(
            ({ a, b }) => "M" + a[0] * w + " " + (grid - a[1]) * h + "L" + b[0] * w + " " + (grid - b[1]) * h,
          )
          .join(""),
      ),
    [edges, grid, w, h],
  );
  const report = mesh?.report;
  function generate() {
    try {
      show(extrudeRegion(region, Number(height)));
      warn("");
    } catch (e) {
      warn(String(e));
    }
  }
  return (
    <section
      aria-label="Region measurements"
      style={{ overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}
    >
      <h4>
        {summary.source} {sign === "negative" ? "<" : ">"} 0
        {region.combination &&
          " " +
            region.combination.operation +
            " (" +
            region.combination.source +
            (region.combination.sign === "negative" ? " < " : " > ") +
            "0)"}
      </h4>
      <p>
        Window [{box.xmin}, {box.xmax}] × [{box.ymin}, {box.ymax}] · {grid} × {grid} grid
      </p>
      <p>
        Area ≈ {fmt(m.area)} · bounds [{fmt(bounds.min)}, {fmt(bounds.max)}]<br />
        Centroid {m.centroid ? pair(m.centroid) : "undefined"}
      </p>
      <p>
        ∫x dA = {fmt(m.intX)} · ∫y dA = {fmt(m.intY)}
        <br />
        Ixx = ∫y² dA ≈ {fmt(m.Ixx)}
        <br />
        Iyy = ∫x² dA ≈ {fmt(m.Iyy)}
        <br />
        Ixy = ∫xy dA ≈ {fmt(m.Ixy)}
      </p>
      {reference && (
        <p>
          Analytical ellipse · area {fmt(reference.area)} · centroid {pair([reference.x, reference.y])}
          <br />
          Ixx {fmt(reference.Ixx)} · Iyy {fmt(reference.Iyy)} · Ixy {fmt(reference.Ixy)}
        </p>
      )}
      <small>
        Adaptive rectangles · {m.probes} midpoint tests near uncertain cells. Only the area bounds are
        certified.
        {region.limited && " Subdivision budget reached."}
      </small>
      <p>
        Sampled topology · components {cells.components} · holes {cells.holes ?? "ambiguous"} · χ{" "}
        {cells.chi ?? "—"}
      </p>
      <GreenPanel region={region} />
      {ring && part && (
        <>
          <label>
            Boundary loop{" "}
            <select value={loops.indexOf(ring)} onChange={(e) => select(loops[+e.target.value].path[0])}>
              {loops.map((l, i) => (
                <option key={i} value={i}>
                  {i + 1} · {l.signedArea > 0 ? "Outer" : "Hole"} · component {l.component}
                </option>
              ))}
            </select>
          </label>
          <p>
            Signed area {fmt(ring.signedArea)} · length {fmt(ring.length)} {ring.clipped ? "· clipped" : ""}
            <br />
            Component {part.id} · area {fmt(part.area)} · centroid {pair(part.centroid)}
          </p>
        </>
      )}
      {line && (
        <>
          <svg
            role="img"
            aria-label="Sampled boundary and centroid"
            viewBox={[-w, -h, (grid + 2) * w, (grid + 2) * h].join(" ")}
            style={{ width: "100%", maxHeight: 245, display: "block", background: "#f2f7fa" }}
          >
            {paths.map((d, k) => (
              <path
                key={k}
                d={d}
                fill="none"
                stroke={k ? "#b55b16" : "#036885"}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {ring && loops.length > 1 && (
              <path
                d={
                  ring.path
                    .map((k, i) => {
                      const [x, y] = edges[k].a;
                      return (i ? "L" : "M") + x * w + " " + (grid - y) * h;
                    })
                    .join("") + "Z"
                }
                fill="none"
                stroke="#ad3870"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {m.centroid && (
              <circle
                cx={(m.centroid[0] - box.xmin) * grid}
                cy={(box.ymax - m.centroid[1]) * grid}
                r={(Math.max(w, h) * grid) / 60}
                fill="#087456"
              />
            )}
            <line
              x1={line.a[0] * w}
              y1={(grid - line.a[1]) * h}
              x2={line.b[0] * w}
              y2={(grid - line.b[1]) * h}
              stroke="#b10e48"
              strokeLinecap="round"
              strokeWidth="7"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <label>
            Boundary edge {edge + 1} of {edges.length}
            <input
              type="range"
              min="0"
              max={edges.length - 1}
              value={edge}
              style={{ width: "100%" }}
              onChange={(e) => select(Number(e.target.value))}
            />
          </label>
          <p>
            {line.clipped ? "Window clip" : "Sampled interface"} · {pair(world(line.a))} →{" "}
            {pair(world(line.b))}
            <br />
            Staircase length {fmt(m.length)} including orange window edges. This is the mesh perimeter.
          </p>
        </>
      )}
      {m.pinch ? (
        <p>Corner contact detected. Refine the grid before extrusion.</p>
      ) : !line ? (
        <p>No sampled interior.</p>
      ) : (
        <>
          <label>
            Extrusion height{" "}
            <input
              type="number"
              step="any"
              min={0.001}
              max={1000}
              value={height}
              onChange={(e) => {
                edit(e.target.value);
                show(undefined);
                warn("");
              }}
            />
          </label>{" "}
          <button type="button" onClick={generate}>
            Extrude region
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {mesh && report && (
        <>
          <p>
            {report.vertices} vertices · {report.triangles} triangles
            <br />
            Mesh volume {fmt(report.volume)} · cell area × height {fmt(report.prismVolume)}
            <br />
            Volume bounds [{fmt(bounds.min * report.height)}, {fmt(bounds.max * report.height)}]<br />
            {report.analyticVolume !== null && (
              <>
                Analytical volume {fmt(report.analyticVolume)} · absolute error{" "}
                {fmt(Math.abs(report.analyticVolume - report.volume))}
              </>
            )}
          </p>
          <a
            download="region-study.json"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(saveRegion(region, mesh, edge))}
          >
            Save region study
          </a>{" "}
          {send && (
            <button
              type="button"
              onClick={() =>
                send({
                  label: "Region · " + summary.source + (sign==="positive"?" > 0":" < 0")+
                    (region.combination?" "+region.combination.operation+" ("+region.combination.source+(region.combination.sign==="positive"?" > 0)":" < 0)"):"")+" · height "+height,
                  positions: mesh.positions.slice(),
                  indices: mesh.indices.slice(),
                  source: { kind: "bakedFromImplicit" },
                  normals: null,
                })
              }
            >
              Open extrusion in Mesh
            </button>
          )}
          <p>
            Reopen from Graph → More → Region study. The file restores this generated mesh and measurements.
            Later Mesh edits need their own project save.
          </p>
        </>
      )}
    </section>
  );
}

export function RegionStudyPanel({ bounds }: { bounds: ReturnType<typeof boundImplicitArea> }) {
  const [sign, choose] = useState<"negative" | "positive">("negative");
  const [operation, setOp] = useState<"single" | Combination["operation"]>("single");
  const [source, edit] = useState("4*x^2+4*y^2-1");
  const [second, setSecond] = useState<Combination["sign"]>("negative");
  const result = useMemo(() => {
    try {
      return integrateRegion(
        bounds,
        sign,
        operation === "single" ? undefined : { source, sign: second, operation },
      );
    } catch (e) {
      return String(e);
    }
  }, [bounds, sign, source, operation, second]);

  return (
    <>
      <label>
        Region sign{" "}
        <select
          value={sign}
          onChange={(e) => choose(e.target.value === "positive" ? "positive" : "negative")}
        >
          <option value="negative">F &lt; 0</option>
          <option value="positive">F &gt; 0</option>
        </select>
      </label>
      <label>
        Set operation{" "}
        <select value={operation} onChange={(e) => setOp(e.target.value as typeof operation)}>
          <option value="single">F only</option>
          {regionOps.map((op) => (
            <option key={op} value={op}>
              {op === "difference" ? "Difference (F minus G)" : op}
            </option>
          ))}
        </select>
      </label>
      {operation !== "single" && (
        <>
          <label>
            Polynomial G(x,y) <input maxLength={1024} value={source} onChange={(e) => edit(e.target.value)} />
          </label>
          <label>
            Second sign{" "}
            <select
              value={second}
              onChange={(e) => setSecond(e.target.value === "positive" ? "positive" : "negative")}
            >
              <option value="negative">G &lt; 0</option>
              <option value="positive">G &gt; 0</option>
            </select>
          </label>
        </>
      )}
      {typeof result === "string" ? (
        <p role="alert">{result}</p>
      ) : (
        <RegionReview
          key={JSON.stringify([bounds.summary, sign, operation, source, second])}
          region={result}
        />
      )}
    </>
  );
}

export function RegionStudyDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [source, edit] = useState("x^2+y^2-1");
  const [bounds, display] = useState<ReturnType<typeof boundImplicitArea>>();
  const [restored, restore] = useState<ReturnType<typeof reopenRegion>>();
  const [error, warn] = useState("");
  const [revision, reset] = useState(0);
  function clear() {
    restore(undefined);
    display(undefined);
    warn("");
    reset((k) => k + 1);
  }
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.closest("details")?.removeAttribute("open");
          ref.current?.showModal();
        }}
      >
        Region study
      </button>
      {typeof document !== "undefined" && createPortal(
        <dialog
          ref={ref}
          aria-label="Implicit region study"
          style={{
            width: "min(440px,90vw)",
            maxHeight: "82vh",
            overflow: "auto",
            borderRadius: 10,
            padding: 18,
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button type="button" style={{ float: "right" }} onClick={() => ref.current?.close()}>
            Close
          </button>
          <h3>Implicit region study</h3>
          <label>
            Open region study{" "}
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const input = e.currentTarget,
                  file = input.files?.[0];
                input.value = "";
                if (!file) return;
                clear();
                input.disabled = true;
                try {
                  if (file.size > 100000) throw Error("Region study too large");
                  const verified = reopenRegion(await file.text());
                  restore(verified);
                  edit(verified.region.summary.source);
                } catch (err) {
                  warn(String(err));
                } finally {
                  input.disabled = false;
                }
              }}
            />
          </label>
          <p>
            Start a new study on [−2, 2]² or use the selected contour’s region area inspector for a custom
            window.
          </p>
          <label>
            Polynomial F(x,y){" "}
            <input
              maxLength={1024}
              value={source}
              onChange={(e) => {
                clear();
                edit(e.target.value);
              }}
            />
          </label>{" "}
          <button
            type="button"
            onClick={() => {
              clear();
              try {
                display(boundImplicitArea(source, { xmin: -2, xmax: 2, ymin: -2, ymax: 2, depth: 6 }));
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            Measure region
          </button>
          {error && <p role="alert">{error}</p>}
          {bounds && <RegionStudyPanel key={revision} bounds={bounds} />}
          {restored && (
            <>
              <p role="status">Verified study and rebuilt extrusion.</p>
              <RegionReview
                key={revision}
                region={restored.region}
                initial={restored.mesh}
                initialEdge={restored.edge}
              />
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
