import { useState } from "react";
import type { GraphReportResult } from "@math3d/core";
export function GraphReportStudyMap({ result }: { result: GraphReportResult }) {
  const [selected, setSelected] = useState<number | null>(null), n = result.settings.mapSize ?? 5;
  const values = result.rows.filter(row => row[4] === "complete" && typeof row[2] === "number").map(row => row[2] as number);
  const min = Math.min(...values), max = Math.max(...values);
  return <section className="graph-report-map" aria-label="Two-parameter measurement map">
    <p>Horizontal: {result.settings.parameter}; vertical: {result.settings.parameter2}. {result.settings.sweepMetric ?? "integral"} · {values.length ? `${Number(min.toPrecision(5))} to ${Number(max.toPrecision(5))}` : "No complete values"}.</p>
    <div className="graph-report-map-frame"><div className="graph-report-map-columns" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>{Array.from({ length: n }, (_, i) => <span key={i}>{Number((result.settings.parameterMin + (result.settings.parameterMax - result.settings.parameterMin) * i / (n - 1)).toPrecision(4))}</span>)}</div>
    <div className="graph-report-map-rows" aria-hidden="true">{Array.from({ length: n }, (_, i) => <span key={i}>{Number(((result.settings.parameter2Max ?? 1) - ((result.settings.parameter2Max ?? 1) - (result.settings.parameter2Min ?? -1)) * i / (n - 1)).toPrecision(4))}</span>)}</div>
    <div className="graph-report-map-grid" style={{ gridTemplateColumns: `repeat(${n},minmax(32px,1fr))` }} onKeyDown={event => {
      const buttons = Array.from(event.currentTarget.querySelectorAll("button")), at = buttons.indexOf(event.target as HTMLButtonElement);
      const delta = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n } as Record<string, number>)[event.key];
      if (delta !== undefined || event.key === "Home" || event.key === "End") { event.preventDefault(); buttons[event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, at + delta!))]?.focus(); }
    }}>{Array.from({ length: n }, (_, j) => result.rows.slice((n - j - 1) * n, (n - j) * n).map((row, i) => {
      const index = (n - j - 1) * n + i, complete = row[4] === "complete" && typeof row[2] === "number";
      const color = complete ? `hsl(${220 - ((row[2] as number) - min) / (max - min || 1) * 170},65%,30%)` : undefined;
      return <button key={index} data-complete={complete} aria-pressed={selected === index} style={{ backgroundColor: color }}
        aria-label={`${result.columns[0]} ${row[0]}, ${result.columns[1]} ${row[1]}: ${complete ? row[2] : `${row[4]}, value withheld`}. Inspect cell details`}
        onClick={() => setSelected(index)}>{complete ? Number((row[2] as number).toPrecision(3)) : "×"}</button>;
    }))}</div></div>
    <p>× Undefined or incomplete; values withheld from the color scale. Discrete samples, no interpolation. Arrow keys move between cells; Enter opens details.</p>
    {selected !== null && <div role="region" aria-label="Study cell details" className="graph2d-report-attention"><strong>Cell {selected + 1} · source r{result.source.revision}</strong>
      <dl>{result.columns.map((column, i) => <div key={i}><dt>{column}</dt><dd>{result.rows[selected]?.[i] ?? "Unavailable"}</dd></div>)}</dl>
      <small>Measurement evaluated with these two parameter overrides. Plot remains at its authored parameters; this cell does not represent that unchanged geometry.</small></div>}
  </section>;
}
