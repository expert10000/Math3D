import { useId, useMemo, useState } from "react";
import { formatGraph2DTick, type Graph2DProbe } from "@math3d/core";
import { downloadGraph2DResultsCsv } from "./downloadGraph2DResultsCsv";
import type { LinkedMetricSource } from "./graph2dCurveMetrics";
import { linkedTableRows, type Graph2DLinkedViewModel, type LinkedProfileQuantity, type LinkedViewRow } from "./graph2dLinkedViewModel";

const PROFILE_LABELS: Record<LinkedProfileQuantity, string> = {
  x: "Horizontal position", y: "Vertical position", slope: "First derivative", convexity: "Second derivative",
  curvature: "Signed curvature", radius: "Curvature radius", speed: "Speed", acceleration: "Acceleration",
};
const W = 320, H = 108, LEFT = 54, RIGHT = 310, TOP = 10, BOTTOM = 85;
const plotWidth = RIGHT - LEFT;
const formatValue = (value: number | null | undefined) => value == null ? "—" : formatGraph2DTick(value);

function profileGeometry(model: Graph2DLinkedViewModel, quantity: LinkedProfileQuantity) {
  const groups = [...model.groups, ...model.previewGroups];
  const values = groups.flatMap(group => group.flatMap(row => row?.[quantity] ?? []));
  const span = model.axis.max - model.axis.min;
  if (!Number.isFinite(span) || span <= 0) return null;
  const min = values.length ? Math.min(...values) : null;
  const max = values.length ? Math.max(...values) : null;
  const scale = Math.max(Math.abs(min ?? 0), Math.abs(max ?? 0)) || 1;
  const low = (min ?? 0) / scale;
  const high = (max ?? 0) / scale;
  const padding = low === high ? 0.1 : (high - low) * 0.06;
  const x = (coordinate: number) => LEFT + (model.project(coordinate) - model.axis.min) / span * plotWidth;
  const y = (value: number) => BOTTOM - (value / scale - (low - padding)) / (high - low + 2 * padding) * (BOTTOM - TOP);
  const paths = groups.map(group => {
    let active = false;
    return group.map(row => {
      const value = row?.[quantity];
      if (!row || value == null) { active = false; return ""; }
      const point = `${x(row.coordinate).toFixed(2)},${y(value).toFixed(2)}`;
      const command = active ? `L${point}` : `M${point}h.01`;
      active = true;
      return command;
    }).join("");
  });
  return { span, x, y, paths, min, max };
}

function Profile({ model, quantity, label, tone, selected, coordinate, onChoose }: {
  model: Graph2DLinkedViewModel;
  quantity: LinkedProfileQuantity;
  label: string;
  tone: "position" | "derivative" | "geometry";
  selected: LinkedViewRow | null;
  coordinate: number | undefined;
  onChoose?: (coordinate: number) => void;
}) {
  const chart = useMemo(() => profileGeometry(model, quantity), [model, quantity]);
  const clipId = useId();
  if (!chart) return <p className="graph2d-profile-empty">No finite values in view.</p>;
  const { span, x, y, paths, min, max } = chart;
  const selectedX = selected ? x(selected.coordinate) : NaN;
  const selectedValue = selected?.[quantity];
  return <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
    aria-label={`${label} by ${model.axisLabel}`} data-testid={`graph2d-linked-${quantity}`}
    className="graph2d-linked-chart" data-tone={tone} tabIndex={onChoose ? 0 : undefined}
    aria-keyshortcuts={onChoose ? "ArrowLeft ArrowRight Home End" : undefined}
    onKeyDown={!onChoose ? undefined : event => {
      const { rows } = model;
      const next = event.key === "Home" ? rows[0]
        : event.key === "End" ? rows.at(-1)
        : event.key === "ArrowLeft" ? [...rows].reverse().find(row => coordinate === undefined || row.coordinate < coordinate)
        : event.key === "ArrowRight" ? rows.find(row => coordinate === undefined || row.coordinate > coordinate)
        : undefined;
      if (!["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (next) onChoose(next.coordinate);
    }}
    onClick={!onChoose ? undefined : event => {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const svgX = (event.clientX - bounds.left) / bounds.width * W;
      const svgY = (event.clientY - bounds.top) / bounds.height * H;
      if (svgX < LEFT || svgX > RIGHT || svgY < TOP || svgY > BOTTOM) return;
      onChoose(model.unproject(model.axis.min + (svgX - LEFT) / plotWidth * span));
    }}>
    <defs><clipPath id={clipId}><rect x={LEFT} y={TOP} width={plotWidth} height={BOTTOM - TOP} /></clipPath></defs>
    <path className="graph2d-linked-axis" d={`M${LEFT},${TOP}V${BOTTOM}H${RIGHT}`} />
    {min !== null && max !== null && min < 0 && max > 0 &&
      <path className="graph2d-linked-zero" d={`M${LEFT},${y(0)}H${RIGHT}`} />}
    {model.axis.scale !== "log10" && model.axis.min < 0 && model.axis.max > 0 &&
      <path className="graph2d-linked-zero" d={`M${x(0)},${TOP}V${BOTTOM}`} />}
    {max === null ? <text x={LEFT + plotWidth / 2} y={(TOP + BOTTOM) / 2} textAnchor="middle">No finite values in view</text> :
      <text x={LEFT - 5} y={max === min ? y(max) + 3 : TOP + 5} textAnchor="end">{formatValue(max)}</text>}
    {min !== null && max !== min && <text x={LEFT - 5} y={BOTTOM} textAnchor="end">{formatValue(min)}</text>}
    <text x={LEFT} y={H - 5}>{formatValue(model.unproject(model.axis.min))}</text>
    <text x={RIGHT} y={H - 5} textAnchor="end">{formatValue(model.unproject(model.axis.max))}</text>
    <g clipPath={`url(#${clipId})`}>
      {paths.map((path, index) => <path key={index} className="graph2d-linked-series" d={path} />)}
      {selected && selectedX >= LEFT && selectedX <= RIGHT && <g data-testid="graph2d-linked-marker">
        <path className="graph2d-linked-cursor" d={`M${selectedX},${TOP}V${BOTTOM}`} />
        {max !== null && selectedValue != null && Number.isFinite(y(selectedValue)) && y(selectedValue) >= TOP && y(selectedValue) <= BOTTOM &&
          <circle cx={selectedX} cy={y(selectedValue)} r={4} className="graph2d-linked-dot" />}
      </g>}
    </g>
  </svg>;
}

function LinkedViewsContent({ source, model, probe, onSelect }: {
  source: LinkedMetricSource;
  model: Graph2DLinkedViewModel | null;
  probe: Graph2DProbe | null;
  onSelect?: (probe: Graph2DProbe) => void;
}) {
  const [position, setPosition] = useState<"x" | "y">("y");
  const [differential, setDifferential] = useState<"first" | "second">("first");
  const [geometry, setGeometry] = useState<"curvature" | "radius">("curvature");
  const [draft, setDraft] = useState<string | null>(null);
  const [coordinateError, setCoordinateError] = useState("");
  const errorId = useId();
  if (!model) return <p role="status">Sampling the current source…</p>;
  const explicit = source.kind === "explicit-cartesian";
  const coordinate = probe?.objectId === source.id ? explicit ? probe.x : probe.parameter : undefined;
  const selected = coordinate === undefined ? null : model.at(coordinate);
  const rows = linkedTableRows(model.rows, selected);
  const positionQuantity = explicit ? "y" : position;
  const differentialQuantity = explicit ? (differential === "first" ? "slope" : "convexity") :
    (differential === "first" ? "speed" : "acceleration");
  const columnLabels = explicit ? ["f(x)", "f′(x)", "κ"] : ["x", "y", "‖r′‖", "κ"];
  const cells = (row: LinkedViewRow) => explicit ? [row.y, row.slope, row.curvature] : [row.x, row.y, row.speed, row.curvature];
  const choose = (value: number) => {
    const next = model.probeAt(value);
    if (!next || !onSelect) return false;
    setDraft(null);
    setCoordinateError("");
    onSelect(next);
    return true;
  };
  const exportSamples = () => {
    const headers = explicit ? ["branch", "x", "f_x", "first_derivative", "second_derivative", "signed_curvature", "curvature_radius"] :
      ["branch", source.kind === "polar" ? "theta" : "t", "x", "y", "speed", "acceleration", "signed_curvature", "curvature_radius"];
    const samples = model.groups.flatMap((group, branch) => group.map(row => [
      branch + 1, row?.coordinate ?? null,
      ...(row ? explicit ? [row.y, row.slope, row.convexity] : [row.x, row.y, row.speed, row.acceleration] :
        Array<null>(explicit ? 3 : 4).fill(null)),
      row?.curvature ?? null, row?.radius ?? null,
    ]));
    downloadGraph2DResultsCsv("graph-linked-samples.csv", headers, samples);
  };
  const chart = (quantity: LinkedProfileQuantity, label: string, tone: "position" | "derivative" | "geometry") =>
    <Profile model={model} quantity={quantity} label={label} tone={tone} selected={selected} coordinate={coordinate}
      onChoose={onSelect ? choose : undefined} />;

  return <>
    <header className="graph2d-linked-header">
      <div className="graph2d-linked-source">
        <h2>Linked views</h2>
        <span title={source.label}>{source.label}</span>
      </div>
      <form className="graph2d-linked-coordinate-form" noValidate onSubmit={event => {
        event.preventDefault();
        const text = draft ?? (coordinate === undefined ? "" : String(coordinate));
        const value = text.trim() ? Number(text) : NaN;
        if (!Number.isFinite(value)) setCoordinateError("Enter a finite coordinate.");
        else if (!choose(value)) setCoordinateError("Choose a coordinate on a sampled branch in view.");
      }}>
        <label>{model.axisLabel} <input type="number" step="any" value={draft ?? (coordinate ?? "")}
          aria-label={`Probe coordinate ${model.axisLabel}`} disabled={!onSelect}
          aria-invalid={coordinateError ? true : undefined} aria-describedby={coordinateError ? errorId : undefined}
          onChange={event => { setDraft(event.currentTarget.value); setCoordinateError(""); }} /></label>
        <button type="submit" disabled={!onSelect}>Set probe</button>
      </form>
      <div className="graph2d-linked-status" data-testid="graph2d-linked-coordinate" role="status">
        {selected ? `${model.axisLabel} = ${formatValue(selected.coordinate)}` : coordinate !== undefined ?
          `${model.axisLabel} = ${formatValue(coordinate)} is outside the sampled view` : "Select a point on a plot or in the table"}
      </div>
      {coordinateError && <p className="graph2d-linked-error" role="alert" id={errorId}>{coordinateError}</p>}
    </header>
    <div className="graph2d-linked-grid">
      <div className="graph2d-linked-card">
        <div className="graph2d-linked-card-header">
          {explicit ? <h3>Function</h3> : <select aria-label="Position profile" value={position}
            onChange={event => setPosition(event.currentTarget.value as typeof position)}>
            <option value="y">Vertical position</option><option value="x">Horizontal position</option>
          </select>}
          <span className="graph2d-linked-value">{formatValue(selected?.[positionQuantity])}</span>
        </div>
        {chart(positionQuantity, explicit ? "Function" : PROFILE_LABELS[position], "position")}
      </div>
      <div className="graph2d-linked-card">
        <div className="graph2d-linked-card-header">
          <select aria-label="Differential profile" value={differential}
            onChange={event => setDifferential(event.currentTarget.value as typeof differential)}>
            <option value="first">{explicit ? "First derivative" : "Speed"}</option>
            <option value="second">{explicit ? "Second derivative" : "Acceleration"}</option>
          </select>
          <span className="graph2d-linked-value">{formatValue(selected?.[differentialQuantity])}</span>
        </div>
        {chart(differentialQuantity, PROFILE_LABELS[differentialQuantity], "derivative")}
      </div>
      <div className="graph2d-linked-card">
        <div className="graph2d-linked-card-header">
          <select aria-label="Curvature profile" value={geometry} onChange={event => setGeometry(event.currentTarget.value as typeof geometry)}>
            <option value="curvature">Signed curvature</option><option value="radius">Curvature radius</option>
          </select>
          <span className="graph2d-linked-value">{formatValue(selected?.[geometry])}</span>
        </div>
        {chart(geometry, PROFILE_LABELS[geometry], "geometry")}
      </div>
      <div className="graph2d-linked-card graph2d-linked-table">
        <div className="graph2d-linked-card-header"><h3>Numerical table</h3>
          <button type="button" onClick={exportSamples} disabled={!model.rows.length}>Export CSV</button>
        </div>
        {rows.length ? <table aria-label="Linked numerical table">
          <thead><tr>{[model.axisLabel, ...columnLabels].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.coordinate} data-selected={selected?.coordinate === row.coordinate}>
            <th scope="row"><button type="button" disabled={!onSelect} aria-pressed={selected?.coordinate === row.coordinate}
              onClick={() => choose(row.coordinate)}>{formatValue(row.coordinate)}</button></th>
            {cells(row).map((value, index) => <td key={columnLabels[index]}>{formatValue(value)}</td>)}
          </tr>)}</tbody>
        </table> : <p className="graph2d-profile-empty">No sampled rows in view.</p>}
      </div>
    </div>
    {model.omittedBranches > 0 && <small>{model.omittedBranches} short sampled branches omitted from the profiles and export.</small>}
  </>;
}
export function Graph2DLinkedViews({ source, model, probe, onSelect }: {
  source: LinkedMetricSource | null;
  model: Graph2DLinkedViewModel | null;
  probe: Graph2DProbe | null;
  onSelect?: (probe: Graph2DProbe) => void;
}) {
  return <section className="graph2d-linked-views" aria-label="Linked views" data-testid="graph2d-linked-views">
    {!source ? <p role="status">Select a visible Cartesian, parametric, or polar curve.</p>
      : <LinkedViewsContent key={source.id} source={source} model={model} probe={probe} onSelect={onSelect} />}
  </section>;
}
