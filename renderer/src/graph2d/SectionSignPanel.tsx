import { useState } from "react";
import type { curveSection } from "./curveSection";
import { archiveSigns, replaySigns, sectionSigns } from "./sectionSigns";

type Cut = ReturnType<typeof curveSection>;
const colors = { positive: "#0e7490", negative: "#c2410c", zero: "#64748b", unresolved: "#a855f7" };
const relation = { positive: "F > 0", negative: "F < 0", zero: "F = 0", unresolved: "Root enclosure" };
export function SectionSignPanel({ section }: { section: Cut }) {
  const [message, setMessage] = useState("");
  const { input } = section;
  const analysis = sectionSigns(section);
  const position = (tick: string) =>
    10 + (280 * (Number(tick) / Number(analysis.denominator) - input.min)) / (input.max - input.min);
  return (
    <details>
      <summary>Sign intervals and lengths</summary>
      <p>
        Read along increasing t. Open intervals exclude their endpoints. Root enclosures remain unclassified.
        Lengths use the coordinate units of the graph.
      </p>
      <svg viewBox="0 0 300 42" width="100%" role="img" aria-label="Polynomial signs along the line">
        {analysis.spans.map((s) => (
          <rect
            key={s.from}
            x={position(s.from)}
            y="4"
            width={position(s.to) - position(s.from)}
            height="12"
            fill={colors[s.sign]}
          >
            <title>{relation[s.sign]}</title>
          </rect>
        ))}
        {section.roots.map((r) => (
          <circle
            key={r.hi}
            cx={position(r.hi)}
            cy={10}
            r={3.5}
            fill={r.exact ? "white" : colors.unresolved}
            stroke="currentColor"
          />
        ))}
        <text x="10" y="33" fill="currentColor" fontSize="12">
          {input.min}
        </text>
        <text x="290" y="33" textAnchor="end" fill="currentColor" fontSize="12">
          {input.max}
        </text>
      </svg>
      {(["negative", "positive", "zero"] as const).map((key) => {
        const m = analysis[key];
        return (
          <div
            key={key}
            style={{ borderLeft: "5px solid " + colors[key], paddingLeft: 6, overflowWrap: "anywhere" }}
          >
            {relation[key]} · length ≈ {Number(m.length.toPrecision(14))}
            {m.lower !== m.upper && " to " + Number(m.maxLength.toPrecision(14))}
          </div>
        );
      })}
      <p>
        Exact t endpoints below share denominator {analysis.denominator}. White markers indicate exact roots.
        Purple marks indicate root enclosures.
      </p>
      <ol style={{ overflowWrap: "anywhere" }}>
        {analysis.spans.map((s) => (
          <li key={s.from}>
            {relation[s.sign]} · ({s.from}, {s.to}
            {s.sign === "unresolved" ? "]" : ")"}
          </li>
        ))}
      </ol>
      <a
        download="section-signs.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(archiveSigns(input))}
      >
        Save sign evidence
      </a>
      <label>
        Verify sign evidence{" "}
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const field = e.currentTarget;
            field.disabled = true;
            try {
              if (file.size > 65536) throw Error("Sign file too large.");
              replaySigns(await file.text(), input);
              setMessage("Sign intervals verified for this line.");
            } catch (err) {
              setMessage(String(err));
            } finally {
              field.disabled = false;
            }
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
