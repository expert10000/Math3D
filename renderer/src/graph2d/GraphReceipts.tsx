import { useState } from "react";
import type { GraphReport } from "../kernel/graphExecution";
import { graphReceipt, importGraphReceipt } from "./graphReceipt";

export function GraphReceipts({
  report,
  accept,
}: {
  report: GraphReport;
  accept: (r: GraphReport) => void;
}) {
  const [text, edit] = useState("");
  const [notice, say] = useState("");
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <details>
      <summary>Portable evidence · Native, Wolfram and Sage</summary>
      <p>
        Paste a Graph exact receipt for this calculation. Imported results are
        checked locally. The reported engine identity and timing are unverified.
      </p>
      {report.rows
        .filter((r) => r.result && !r.imported)
        .map((r) => (
          <button
            type="button"
            key={r.jobId}
            onClick={() =>
              attempt(() => {
                edit(graphReceipt(report, r));
                say("Receipt ready to copy.");
              })
            }
          >
            Show {r.provider} receipt
          </button>
        ))}
      <textarea
        aria-label="Exact receipt JSON"
        rows={4}
        style={{ width: "100%" }}
        value={text}
        onChange={(e) => edit(e.target.value)}
        maxLength={65536}
      />
      <button
        type="button"
        onClick={() =>
          attempt(() => {
            accept(importGraphReceipt(report, text, report.source));
            say("Imported and checked locally.");
          })
        }
      >
        Check receipt
      </button>
      <span role="status">{notice}</span>
    </details>
  );
}
