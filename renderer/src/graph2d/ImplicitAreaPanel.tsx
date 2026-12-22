import { RegionStudyPanel } from "./RegionStudyPanel";
import { useState } from "react";
import { boundImplicitArea, verifyImplicitArea, type AreaWindow } from "./implicitArea";
const labels = [
  ["xmin", "Minimum x"],
  ["xmax", "Maximum x"],
  ["ymin", "Minimum y"],
  ["ymax", "Maximum y"],
] as const;
const regions = [
  ["negative", "F < 0", "#0e7490"],
  ["positive", "F > 0", "#e8b365"],
  ["unresolved", "Unresolved", "#8b87a5"],
] as const;

function AreaResult({ result }: { result: ReturnType<typeof boundImplicitArea> }) {
  const { summary, grid, leaves } = result,
    { window: box } = summary;
  const [message, setMessage] = useState("");
  const w = box.xmax - box.xmin,
    h = box.ymax - box.ymin;
  const path = (region: string) =>
    leaves
      .filter((c) => c.region === region)
      .map(
        ({ x, y, size }) =>
          "M" + x * w + " " + (grid - y - size) * h + "h" + size * w + "v" + size * h + "h-" + size * w + "Z",
      )
      .join("");
  return (
    <section aria-label="Area bounds">
      <p>
        {summary.source} = 0 · [{box.xmin}, {box.xmax}] × [{box.ymin}, {box.ymax}]
      </p>
      <svg
        role="img"
        aria-label="Polynomial sign cells"
        viewBox={"0 0 " + grid * w + " " + grid * h}
        style={{ width: "100%", maxHeight: 280 }}
        shapeRendering="crispEdges"
      >
        {regions.map(([key, label, color]) => (
          <path key={key} fill={color} d={path(key)}>
            <title>{label}</title>
          </path>
        ))}
      </svg>
      {regions.map(([key, label, color]) => (
        <p key={key} style={{ borderLeft: "6px solid " + color, paddingLeft: 6, overflowWrap: "anywhere" }}>
          <strong>{label}</strong>{" "}
          {key === "unresolved"
            ? summary.unresolvedArea
            : "[" + summary[key].min + ", " + summary[key].max + "]"}{" "}
          u²
        </p>
      ))}
      <p>
        {summary.visited} cells checked · depth limit {box.depth}.{" "}
        {summary.limited ? "Cell budget reached. Unexamined subdivisions remain unresolved." : ""}
      </p>
      <a
        download="implicit-area.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(summary))}
      >
        Save area evidence
      </a>
      <label>
        Verify area evidence{" "}
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0],
              field = e.currentTarget;
            field.value = "";
            if (!file) return;
            field.disabled = true;
            try {
              if (file.size > 32768) throw Error("Area file too large.");
              verifyImplicitArea(await file.text(), summary.source, box);
              setMessage("Area bounds verified for this window.");
            } catch (err) {
              setMessage(String(err));
            } finally {
              field.disabled = false;
            }
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
      <RegionStudyPanel bounds={result} />
    </section>
  );
}
export function ImplicitAreaPanel({ source }: { source: string }) {
  const [input, edit] = useState({ xmin: "-2", xmax: "2", ymin: "-2", ymax: "2", depth: "6" });
  const [result, display] = useState<ReturnType<typeof boundImplicitArea>>();
  const [error, warn] = useState("");
  function change(key: keyof AreaWindow, value: string) {
    edit({ ...input, [key]: value });
    display(undefined);
    warn("");
  }
  function compute() {
    try {
      const read = (key: keyof AreaWindow) => (input[key].trim() ? Number(input[key]) : NaN);
      display(
        boundImplicitArea(source, {
          xmin: read("xmin"),
          xmax: read("xmax"),
          ymin: read("ymin"),
          ymax: read("ymax"),
          depth: read("depth"),
        }),
      );
      warn("");
    } catch (e) {
      display(undefined);
      warn(String(e));
    }
  }
  return (
    <details>
      <summary>Implicit region area</summary>
      <p>
        Bound both signs of the polynomial in a rectangle. Each uncertain cell contributes to the upper bound
        only. A larger depth can narrow the range.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
        {labels.map(([key, label]) => (
          <label key={key}>
            {label}{" "}
            <input
              type="number"
              step={1}
              min={-1000}
              max={1000}
              value={input[key]}
              style={{ width: "100%" }}
              onChange={(e) => change(key, e.target.value)}
            />
          </label>
        ))}
      </div>
      <label>
        Subdivision depth{" "}
        <select value={input.depth} onChange={(e) => change("depth", e.target.value)}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>{" "}
      <button type="button" onClick={compute}>
        Bound region area
      </button>
      {error && <p role="alert">{error}</p>}
      {result && <AreaResult result={result} />}
    </details>
  );
}
