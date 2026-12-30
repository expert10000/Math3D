import { linkState } from "./TubeGraph";
import React from "react";
import { retainTube, setLink } from "./geometry/tubeVariants.js";
import { tubeComparisonStation, tubeSeries } from "../graph2d/tubeComparison";
import { fmt } from "./geometry/studyPlan.js";

const dimensions = [
  ["profile", "Profile radius", 0.15, 2, 0.05],
  ["wall", "Wall", 0.01, 0.5, 0.01],
  ["radius", "Bend radius", 0.05, 10, 0.05],
];
function Profiles({ pair, plot, graph, input, change, locate }) {
  const metric = input.comparisonMetric ?? "clearance";
  const [status, tell] = React.useState("");
  const link = input.graphs?.[metric];
  const state = linkState(graph, link, pair);
  const station = input.path.station ?? 0.5;
  const move = (value) =>
    change({ ...input, path: { ...input.path, station: Math.min(1, Math.max(0, value)) } });
  React.useEffect(() => tell(""), [metric, input.values, input.path]);
  const lines = pair.map((v) => tubeSeries(v, metric));
  const reading = tubeComparisonStation(lines, station);
  const y = lines.flat().map((p) => p.y),
    min = Math.min(...y, 0),
    max = Math.max(...y, 0),
    span = max - min || 1;
  const Y = (v) => 12 + (74 * (max - v)) / span;
  return (
    <>
      <label>
        Plot{" "}
        <select aria-label="Comparison metric" value={metric} onChange={(e) => change({ ...input, comparisonMetric: e.target.value })}>
          <option value="clearance">Clearance (u)</option>
          <option value="volume">Ideal cumulative volume (u³)</option>
        </select>
      </label>
      <svg
        viewBox="0 0 280 109"
        width="100%"
        role="slider"
        tabIndex={0}
        aria-valuenow={Math.round(100 * station)}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{ cursor: "crosshair" }}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            move(e.key === "Home" ? 0 : e.key === "End" ? 1 : station + (e.key === "ArrowLeft" ? -0.025 : 0.025));
          }
        }}
        onClick={(e) => {
          const svg = e.currentTarget,
            p = svg.createSVGPoint();
          p.x = e.clientX;
          p.y = e.clientY;
          move((p.matrixTransform(svg.getScreenCTM().inverse()).x - 56) / 214);
        }}
        aria-label="A and B against normalized path distance"
      >
        <path d="M56 12V86H270" stroke="currentColor" opacity=".35" fill="none" />
        <path d={"M56 " + Y(0) + "H270"} stroke="currentColor" opacity=".4" />
        {lines.map((l, i) => (
          <polyline
            key={i}
            points={l.map((p) => [56 + p.x * 214, Y(p.y)].join(",")).join(" ")}
            fill="none"
            stroke={i ? "#087e78" : "#c1571b"}
            strokeWidth={i ? 2.5 : 3.5}
            strokeDasharray={i ? undefined : "5 3"}
          />
        ))}
        {metric === "clearance" && pair.map((variant, i) => {
          const { firstKnownContact } = variant.clearanceEvidence;
          if (firstKnownContact === null) return null;
          const x = 56 + 214 * firstKnownContact / variant.length;
          return <line key={`contact-${i}`} x1={x} x2={x} y1={12} y2={86}
            stroke={i ? "#087e78" : "#c1571b"} strokeDasharray="2 3">
            <title>{`${i ? "B" : "A"} · first recorded threshold at ${fmt(firstKnownContact)} u`}</title>
          </line>;
        })}
        <line
          x1={56 + 214 * station}
          x2={56 + 214 * station}
          y1={8}
          y2={86}
          stroke="#b37a0e"
          strokeWidth="2"
        />
        <g fill="currentColor" fontSize="10">
          <text x="1" y="15">
            {Number(max.toPrecision(4))}
          </text>
          <text x="1" y="88">
            {Number(min.toPrecision(4))}
          </text>
          <text x="54" y="102">
            0
          </text>
          <text x="118" y="102">
            Station s/L
          </text>
          <text x="265" y="102">
            1
          </text>
        </g>
      </svg>
      <small data-testid="tube-station">
        Section {fmt(station * 100)}% · click either curve to move both sections. 41 samples per path.
      </small>
      <small data-testid="tube-comparison-station-reading">
        A {fmt(station * pair[0].length)} u · B {fmt(station * pair[1].length)} u along their respective paths.
        {" "}B − A {fmt(reading.values[1] - reading.values[0])} {metric === "volume" ? "u³" : "u"} · {reading.exact ? "sampled" : "interpolated"}.
      </small>
      {link && (
        <output data-testid="tube-link-state">
          {
            {
              current: "Linked · current",
              stale: "Stale · tube values changed",
              edited: "Graph edited · plot a new pair to keep those edits",
              missing: "Graph pair unavailable · plot a new pair",
            }[state]
          }
        </output>
      )}
      {state === "current" && <button onClick={() => locate(link, reading.nearest / 40)}>
        {reading.exact ? "Open station in Graph" : "Open nearest sampled station in Graph"}</button>}
      <button
        onClick={() => {
          try {
            const updated = plot(pair, metric, state === "stale" ? link : undefined);
            change({ ...input, graphs: { ...input.graphs, [metric]: updated } });
            tell(state === "stale" ? "Refreshed A and B in Graph." : "Added A and B to Graph.");
          } catch (e) {
            tell(e.message);
          }
        }}
      >
        {state === "stale"
          ? "Refresh both in Graph"
          : state === "new"
            ? "Plot both in Graph"
            : "Plot as new pair"}
      </button>
      {status && <span role="status">{status}</span>}
    </>
  );
}

export function TubeComparison({ input, result, change, plot, graph, locate }) {
  const { pair } = result,
    review = input.stage === 4;
  if (!input.variant)
    return (
      !review && (
        <button disabled={!!result.error} onClick={() => change(retainTube(input))}>
          Keep A and edit B
        </button>
      )
    );
  const update = (i, x) => {
    const next = structuredClone(input);
    if (i === 2) next.path.radius = x;
    else next.values[i] = x;
    change(next);
  };
  return (
    <section className="tube-editor" aria-label="Variant comparison">
      {!review && (
        <>
          <strong>Edit B · link dimensions to A</strong>
          {dimensions.map(([key, label, min, max, step], i) => {
            const value = i === 2 ? input.path.radius : input.values[i];
            return (
              <div key={key} className="row31">
                <label>
                  {label} B
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    value={Number.isFinite(value) ? value : ""}
                    onChange={(e) => update(i, e.target.valueAsNumber)}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    aria-label={"Link " + label}
                    checked={input.variant.links.includes(key)}
                    onChange={(e) => change(setLink(input, key, e.target.checked))}
                  />{" "}
                  Link to A
                </label>
              </div>
            );
          })}
          <button
            onClick={() => {
              const { variant, graphs, comparisonMetric, ...rest } = input;
              change(rest);
            }}
          >
            Remove A
          </button>
        </>
      )}
      {pair && (
        <>
          <table className="tube-table" data-testid="tube-comparison">
            <thead>
              <tr>
                <th>Quantity</th>
                <th>A · dashed</th>
                <th>B · solid</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Bend radius", "radius"],
                ["Profile radius", "profile"],
                ["Wall", "wall"],
                ["Length", "length"],
                ["Mesh volume (u³)", "volume"],
                [pair[0].status ? "Sample min (u)" : "Min gap (u)", "minimum"],
              ].map(([label, key]) => (
                <tr key={key}>
                  <th>{label}</th>
                  {pair.map((v, i) => (
                    <td key={i} data-testid={"tube-" + (i ? "b" : "a") + "-" + key}>
                      {fmt(v[key])}
                    </td>
                  ))}
                </tr>
              ))}
              <tr><th scope="row">Clearance status</th>{pair.map(({ clearanceEvidence }, i) => <td key={i}>{clearanceEvidence.status}</td>)}</tr>
              <tr><th scope="row">Clearance lower bound (u)</th>{pair.map(({ clearanceEvidence }, i) =>
                <td key={i}>{clearanceEvidence.lower === null ? "—" : fmt(clearanceEvidence.lower)}</td>)}</tr>
              <tr><th scope="row">First recorded threshold (u)</th>{pair.map(({ clearanceEvidence, length }, i) => {
                const distance = clearanceEvidence.firstKnownContact;
                return <td key={i}>{distance === null ? "—" : <button type="button"
                  aria-label={`Locate ${i ? "B" : "A"} threshold at ${fmt(distance)} scene units`}
                  onClick={() => change({ ...input, path: { ...input.path, station: distance / length } })}>{fmt(distance)}</button>}</td>;
              })}</tr>
            </tbody>
          </table>
          <small>
            B − A · ΔV {fmt(pair[1].volume - pair[0].volume)} u³ · Δ gap{" "}
            {fmt(pair[1].minimum - pair[0].minimum)} u
          </small>
          {pair[0].status && (
            <small>
              At B’s placement · A {pair[0].status} · B {pair[1].status}. The orange copy is offset for
              display.
            </small>
          )}
          <Profiles pair={pair} plot={plot} input={input} change={change} graph={graph} locate={locate} />
        </>
      )}
    </section>
  );
}
