import { MeshStudyDraft } from "./TorusMeshView";
import { useRef, useState } from "react";
import { archiveTorusSweep, replayTorusSweep, studyTorusSweep, type TorusSweep } from "@math3d/core";

const fmt = (x: number) => String(Number(x.toPrecision(7)));
type Selection = ReturnType<typeof replayTorusSweep>;
type Insert = (source: string) => void;

export function ComparisonReplay({ insert }: { insert: Insert }) {
  const [saved, review] = useState<Selection>();
  const [message, setMessage] = useState("");
  const request = useRef(0);
  return (
    <section aria-label="Saved torus comparison">
      <label>
        Replay torus comparison{" "}
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const id = ++request.current;
            review(undefined);
            setMessage("Checking comparison…");
            try {
              if (file.size > 131072) throw Error("Comparison file too large.");
              const selection = replayTorusSweep(await file.text());
              if (id === request.current) {
                review(selection);
                setMessage("Verified against a recomputed sweep.");
              }
            } catch (err) {
              if (id === request.current) setMessage(String(err));
            }
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
      {saved && <TorusComparison key={request.current} {...saved} insert={insert} />}
    </section>
  );
}

export function TorusComparison({
  table,
  insert,
  index,
  baseline,
}: {
  table: TorusSweep;
  insert: Insert;
  index?: number;
  baseline?: number;
}) {
  const valid = table.rows.flatMap((r, i) => (r.valid ? [i] : []));
  const [selection, select] = useState({ index: index ?? valid.at(-1)!, baseline: baseline ?? valid[0] });
  if (!valid.length) return <p>No ring samples to compare.</p>;
  const study = studyTorusSweep(table, selection.index, selection.baseline);
  const { current, reference, delta, levels, command, limitation } = study;
  const maxError = levels[0].relativeVolumeError;
  const pts = (key: "relativeAreaError" | "relativeVolumeError") =>
    levels.map((a, i) => [20 + 52 * i, 14 - 14 * Math.log2(a[key] / maxError)].join(",")).join(" ");
  return (
    <fieldset style={{ minWidth: 0 }}>
      <legend>Compare ring samples</legend>
      <small>
        {table.rows.length}/{table.total} samples · {table.status} · {table.rows.length - valid.length} masked
      </small>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(["baseline", "index"] as const).map((key) => (
          <label key={key}>
            {key === "index" ? "Selected radius" : "Reference radius"}{" "}
            <select
              style={{ maxWidth: "100%" }}
              value={selection[key]}
              onChange={(e) => select({ ...selection, [key]: Number(e.target.value) })}
            >
              {valid.map((i) => (
                <option key={i} value={i}>
                  #{i + 1} · R = {table.rows[i].R}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p aria-live="polite">
        R = {fmt(current.R)}, r = {fmt(current.r)} · change from R = {fmt(reference.R)}
      </p>
      <dl>
        {(
          [
            ["area", "Area", "u²"],
            ["volume", "Volume", "u³"],
            ["outerK", "Outer K", "u⁻²"],
            ["innerK", "Inner K", "u⁻²"],
          ] as const
        ).map(([k, label, units]) => (
          <div key={k}>
            <dt>
              {label} ({units})
            </dt>
            <dd>
              {fmt(current[k])} · Δ {fmt(delta[k])}
            </dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>Profile convergence</summary>
        <p>
          Revolve an inscribed polygon around the torus axis. Each step doubles its sides. Lower points mean
          smaller relative errors on a logarithmic scale.
        </p>
        <svg
          role="img"
          aria-label="Relative errors by profile sides"
          viewBox="0 0 300 210"
          width="100%"
          style={{ maxWidth: 420 }}
        >
          <polyline points={pts("relativeAreaError")} stroke="#0891b2" fill="none" strokeWidth="2" />
          <polyline
            points={pts("relativeVolumeError")}
            stroke="#d97706"
            fill="none"
            strokeDasharray="5 3"
            strokeWidth="2"
          />
          {levels.map(({ sides }, i) => (
            <text key={sides} x={20 + 52 * i} y="205" fontSize="12" textAnchor="middle" fill="currentColor">
              {sides}
            </text>
          ))}
        </svg>
        <small>Area (solid) · Volume (dashed)</small>
        <ol>
          {levels.map((l) => (
            <li key={l.sides}>
              {l.sides} sides · {fmt(l.relativeAreaError)} · {fmt(l.relativeVolumeError)}
            </li>
          ))}
        </ol>
      </details>
      <MeshStudyDraft R={current.R} r={current.r} insert={insert} />
      {command ? (
        <button type="button" onClick={() => insert(command)}>
          Edit selected surface command
        </button>
      ) : (
        <p>{limitation}</p>
      )}{" "}
      <a
        download="torus-comparison.json"
        href={
          "data:application/json;charset=utf-8," +
          encodeURIComponent(archiveTorusSweep(table, selection.index, selection.baseline))
        }
      >
        Save comparison
      </a>
    </fieldset>
  );
}
