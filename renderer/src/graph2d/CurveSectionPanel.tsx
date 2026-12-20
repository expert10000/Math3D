import { SectionSignPanel } from "./SectionSignPanel";
import { useState } from "react";
import { curveSection, archiveSection, restoreSection } from "./curveSection";
const labels = ["Direction x", "Direction y", "Start t", "End t"];
const fmt = (n: number) => String(Number(n.toPrecision(10)));
export function CurveSectionPanel({ source, x, y }: { source: string; x: number; y: number }) {
  const [values, set] = useState(["1", "0", "-4", "4"]);
  const [message, warn] = useState("");
  const [section, show] = useState<ReturnType<typeof curveSection>>();
  function run() {
    warn("");
    show(undefined);
    try {
      const [dx, dy, min, max] = values.map((v) => (v.trim() ? Number(v) : NaN));
      show(curveSection({ source, x, y, dx, dy, min, max }));
    } catch (e) {
      warn(String(e));
    }
  }
  function save() {
    if (!section) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([archiveSection(section.input)], { type: "application/json" }));
    a.download = "line-section.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const pos = (t: number) =>
    section ? 14 + (272 * (t - section.input.min)) / (section.input.max - section.input.min) : 0;
  return (
    <section aria-label="Line intersections">
      <h4>Line intersections</h4>
      <p>
        Start from ({x}, {y}) and follow the direction vector times t. Both endpoints count.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
        {labels.map((label, i) => (
          <label key={label}>
            {label}{" "}
            <input
              aria-label={label}
              type="number"
              step={1}
              min={-100}
              max={100}
              style={{ width: "100%" }}
              value={values[i]}
              onChange={(e) => {
                set(values.map((v, k) => (i === k ? e.target.value : v)));
                show(undefined);
                warn("");
              }}
            />
          </label>
        ))}
      </div>
      <button type="button" onClick={run}>
        Find intersections
      </button>
      {section && (
        <>
          {section.status === "line component" ? (
            <p>The whole line lies on the curve.</p>
          ) : (
            <>
              <p>
                {section.roots.reduce((a, r) => a + r.count, 0)} distinct intersections · {section.status}
              </p>
              <svg viewBox="0 0 300 56" width="100%" role="img" aria-label="Intersection parameters">
                <path d="M14 24H286" stroke="currentColor" />
                <text x="14" y="46" fontSize="11" fill="currentColor">
                  {section.input.min}
                </text>
                <text x="286" textAnchor="end" y="46" fontSize="11" fill="currentColor">
                  {section.input.max}
                </text>
                {section.roots.map((root, i) => (
                  <g key={root.hi}>
                    <circle cx={pos(root.t)} cy="24" r="5" fill={root.order === 1 ? "#0891b2" : "#d97706"} />
                    <text x={pos(root.t)} y="13" textAnchor="middle" fill="currentColor" fontSize="10">
                      {i + 1}
                    </text>
                  </g>
                ))}
              </svg>
              <ol>
                {section.roots.map((r) => (
                  <li key={r.hi}>
                    {r.order === null
                      ? r.count + " unresolved roots"
                      : "Order " + r.order + (r.order % 2 ? " · sign change" : " · same sign")}
                    {" · t ≈ " + fmt(r.t) + " · (" + r.point.map(fmt).join(", ") + ")"}
                    <div style={{ overflowWrap: "anywhere" }}>
                      {r.exact
                        ? "Exact t = " + r.hi + "/" + section.denominator
                        : "t in (" + r.lo + ", " + r.hi + "] / " + section.denominator}
                    </div>
                  </li>
                ))}
              </ol>
              <small>Exact coefficients in ascending powers of t: {section.coefficients.join(", ")}</small>
            </>
          )}
          <SectionSignPanel key={JSON.stringify(section.input)} section={section} />
          <button type="button" onClick={save}>
            Save line evidence
          </button>
        </>
      )}
      <label>
        Replay line evidence
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.size > 32768) throw Error("Section file too large.");
              const verified = restoreSection(await file.text(), source),
                a = verified.input;
              if (a.x !== x || a.y !== y)
                throw Error("Select the original point (" + a.x + ", " + a.y + ").");
              set([a.dx, a.dy, a.min, a.max].map(String));
              show(verified);
              warn("Line section verified");
            } catch (err) {
              warn(String(err));
            }
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
