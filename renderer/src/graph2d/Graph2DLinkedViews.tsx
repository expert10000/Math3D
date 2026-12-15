import { useState } from "react";
import type { Graph2DProbe } from "@math3d/core";
import { scalarLegendValue } from "../components/ScalarColorLegend";
import type { LinkedMetricSource } from "./graph2dCurveMetrics";
import type { Graph2DLinkedViewModel, LinkedProfileQuantity, LinkedViewRow } from "./graph2dLinkedViewModel";

const PROFILE_LABELS: Record<LinkedProfileQuantity, string> = {
  y: "Function", slope: "First derivative", convexity: "Second derivative",
  curvature: "Signed curvature", radius: "Curvature radius", speed: "Speed", acceleration: "Acceleration",
};
const W = 260, H = 104, LEFT = 42, RIGHT = 252, TOP = 9, BOTTOM = 83;

function Profile({ model, quantity, selected, onSelect }: {
  model: Graph2DLinkedViewModel;
  quantity: LinkedProfileQuantity;
  selected: LinkedViewRow | null;
  onSelect?: (probe: Graph2DProbe) => void;
}) {
  const values = model.groups.flatMap(group => group.flatMap(row => {
    const value = row?.[quantity];
    return value == null ? [] : [value];
  }));
  const min = Math.min(...values), max = Math.max(...values);
  const flatPadding = min === max ? Math.max(Math.abs(min) * 0.1, 0.1) : 0;
  const low = min - flatPadding, high = max + flatPadding;
  const span = model.axis.max - model.axis.min;
  const x = (coordinate: number) => LEFT + (model.project(coordinate) - model.axis.min) / span * (RIGHT - LEFT);
  const y = (value: number) => BOTTOM - (value - low) / (high - low) * (BOTTOM - TOP);
  if (!values.length || !Number.isFinite(span) || span <= 0) return <p className="graph2d-profile-empty">No finite values in view.</p>;
  const paths = model.groups.map(group => {
    let active = false;
    return group.map(row => {
      if (!row || row[quantity] === null) { active = false; return ""; }
      const command = active ? "L" : "M";
      active = true;
      return `${command}${x(row.coordinate).toFixed(2)},${y(row[quantity]).toFixed(2)}`;
    }).join("");
  });
  const selectedX = selected ? x(selected.coordinate) : NaN;
  const selectedValue = selected?.[quantity];
  return <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
    aria-label={`${PROFILE_LABELS[quantity]} by ${model.axisLabel}`} data-testid={`graph2d-linked-${quantity}`}
    className="graph2d-linked-chart" onClick={!onSelect ? undefined : event => {
      const bounds = event.currentTarget.getBoundingClientRect();
      const svgX = (event.clientX - bounds.left) / bounds.width * W;
      if (svgX < LEFT || svgX > RIGHT) return;
      const coordinate = model.unproject(model.axis.min + (svgX - LEFT) / (RIGHT - LEFT) * span);
      if (model.at(coordinate)?.[quantity] == null) return;
      const probe = model.probeAt(coordinate);
      if (probe) onSelect(probe);
    }}>
    <path className="graph2d-linked-axis" d={`M${LEFT},${TOP}V${BOTTOM}H${RIGHT}`} />
    {low < 0 && high > 0 && <path className="graph2d-linked-zero" d={`M${LEFT},${y(0)}H${RIGHT}`} />}
    <text x={LEFT - 5} y={TOP + 4} textAnchor="end">{scalarLegendValue(high)}</text>
    <text x={LEFT - 5} y={BOTTOM} textAnchor="end">{scalarLegendValue(low)}</text>
    <text x={LEFT} y={H - 5}>{scalarLegendValue(model.unproject(model.axis.min))}</text>
    <text x={RIGHT} y={H - 5} textAnchor="end">{scalarLegendValue(model.unproject(model.axis.max))}</text>
    {paths.map((path, index) => <path key={index} className="graph2d-linked-series" d={path} />)}
    {selectedX >= LEFT && selectedX <= RIGHT && <g data-testid="graph2d-linked-marker">
      <path className="graph2d-linked-cursor" d={`M${selectedX},${TOP}V${BOTTOM}`} />
      {selectedValue != null && selectedValue >= low && selectedValue <= high &&
        <circle cx={selectedX} cy={y(selectedValue)} r={4} className="graph2d-linked-dot" />}
    </g>}
  </svg>;
}

export function Graph2DLinkedViews({ source, model, probe, onSelect }: {
  source: LinkedMetricSource | null;
  model: Graph2DLinkedViewModel | null;
  probe: Graph2DProbe | null;
  onSelect?: (probe: Graph2DProbe) => void;
}) {
  const [first, setFirst] = useState<LinkedProfileQuantity>("slope");
  const [second, setSecond] = useState<LinkedProfileQuantity>("curvature");
  if (!source) return <section className="graph2d-linked-views" aria-label="Linked views">
    <p>Select a visible Cartesian, parametric, or polar curve.</p>
  </section>;
  if (!model) return <section className="graph2d-linked-views" aria-label="Linked views"><p>Sampling the current source…</p></section>;
  const explicit = source.kind === "explicit-cartesian";
  const firstOptions: LinkedProfileQuantity[] = explicit ? ["slope", "convexity", "y"] : ["speed", "acceleration"];
  const secondOptions: LinkedProfileQuantity[] = ["curvature", "radius"];
  const activeFirst = firstOptions.includes(first) ? first : firstOptions[0];
  const coordinate = probe?.objectId === source.id ? explicit ? probe.x : probe.parameter : undefined;
  const selected = coordinate === undefined ? null : model.read(coordinate);
  const rows = model.groups.flat().filter(row => row !== null);
  const summaryCount = Math.min(4, rows.length);
  const summaryRows = Array.from({ length: summaryCount }, (_, index) =>
    rows[Math.round(index * (rows.length - 1) / Math.max(1, summaryCount - 1))]);
  const shown = [...new Map([...summaryRows, ...(selected ? [selected] : [])].map(row => [row.coordinate, row])).values()]
    .sort((a, b) => a.coordinate - b.coordinate);
  const choose = (coordinate: number) => {
    const next = model.probeAt(coordinate);
    if (next) onSelect?.(next);
  };
  return <section className="graph2d-linked-views" data-testid="graph2d-linked-views" aria-label="Linked views">
    <header>
      <strong>Linked views · {source.label}</strong>
      <span data-testid="graph2d-linked-coordinate">{selected ? `${model.axisLabel} = ${scalarLegendValue(selected.coordinate)}` : "Select a point"}</span>
    </header>
    <div className="graph2d-linked-grid">
      <div>
        <select aria-label="Left linked profile" value={activeFirst} onChange={event => setFirst(event.currentTarget.value as LinkedProfileQuantity)}>
          {firstOptions.map(quantity => <option key={quantity} value={quantity}>{PROFILE_LABELS[quantity]}</option>)}
        </select>
        <Profile model={model} quantity={activeFirst} selected={selected} onSelect={onSelect} />
      </div>
      <div>
        <select aria-label="Right linked profile" value={second} onChange={event => setSecond(event.currentTarget.value as LinkedProfileQuantity)}>
          {secondOptions.map(quantity => <option key={quantity} value={quantity}>{PROFILE_LABELS[quantity]}</option>)}
        </select>
        <Profile model={model} quantity={second} selected={selected} onSelect={onSelect} />
      </div>
      <div className="graph2d-linked-table">
        <strong>Numerical table</strong>
        <table aria-label="Linked numerical table">
          <thead><tr>{(explicit ? [model.axisLabel, "f(x)", "f′(x)", "κ"] : [model.axisLabel, "x", "y", "‖r′‖", "κ"])
            .map((label, index) => <th scope="col" key={index}>{label}</th>)}</tr></thead>
          <tbody>{shown.map(row => <tr key={row.coordinate} data-selected={selected?.coordinate === row.coordinate}>
            <th scope="row"><button type="button" disabled={!onSelect || !model.probeAt(row.coordinate)}
              aria-pressed={selected?.coordinate === row.coordinate} onClick={() => choose(row.coordinate)}>{scalarLegendValue(row.coordinate)}</button></th>
            {(explicit ? [row.y, row.slope, row.curvature] : [row.x, row.y, row.speed, row.curvature])
              .map((value, index) => <td key={index}>{scalarLegendValue(value)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </div>
    {model.omittedBranches > 0 && <small>{model.omittedBranches} short sampled branches omitted from the profiles.</small>}
  </section>;
}
