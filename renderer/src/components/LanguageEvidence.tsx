import { useState } from "react";
import { inspectableCatalog, inspectFixture } from "../kernel/languageEvidence";

export function LanguageEvidence() {
  const [id, select] = useState("WL032"),
    [result, display] = useState<ReturnType<typeof inspectFixture>>();
  const f = inspectableCatalog.find((item) => item.id === id)!;
  const [span, highlight] = useState<[number, number]>([0, 0]);
  return (
    <details className="lab-card">
      <summary>Language 1 · signature evidence</summary>
      <label>
        Baseline fixture
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value);
            display(undefined);
            highlight([0, 0]);
          }}
        >
          {inspectableCatalog.map((row) => (
            <option key={row.id} value={row.id}>
              {row.id} · {row.signature}
            </option>
          ))}
        </select>
      </label>
      <p>
        {f.profile} · {f.descriptor.help}
      </p>
      <p>
        {f.baseline
          ? `Recorded example · CLI ${f.baseline.cli} · Chromium kernel ${f.baseline.browser}`
          : "Unverified or changed example"}
      </p>
      <pre style={{ whiteSpace: "pre-wrap" }}>
        {f.input.slice(0, span[0])}
        <mark>{f.input.slice(...span)}</mark>
        {f.input.slice(span[1])}
      </pre>
      <button type="button" onClick={() => display(inspectFixture(id))}>
        Inspect isolated native run
      </button>
      {result && (
        <>
          <p role="status">
            {result.status} · requested {result.requested} · actual {result.actual ?? "none"}
          </p>
          {result.effect.map((step, i) => (
            <button key={i} type="button" onClick={() => highlight([step.span.start, step.span.end])}>
              {step.head} · {step.effect}
            </button>
          ))}
          <pre style={{ maxHeight: 360, overflow: "auto", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {JSON.stringify(result, (_, v) => (typeof v === "bigint" ? String(v) : v), 2).slice(0, 32000)}
          </pre>
          <small>
            Inspection is limited to 32,000 characters. Successful execution alone does not establish
            compatibility.
          </small>
        </>
      )}
    </details>
  );
}
