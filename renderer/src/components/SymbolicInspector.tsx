import { notebookDraft } from "../kernel/commandNotebook";
import type { LabInput } from "../kernel/kernelLab";
import { useState } from "react";
import { probeSymbolic, exploreCommands, type NativeSymbolicValue } from "@math3d/core";

export function SymbolicInspector({
  result,
  rerun,
  onCell,
}: {
  onCell?: (draft: LabInput) => void;
  result: NativeSymbolicValue;
  rerun: (text: string) => void;
}) {
  const [x, setX] = useState(1);
  const entry = exploreCommands(result.head).find((d) => d.head === result.head)!;
  const draft = notebookDraft(result);
  let probe: string;
  try {
    probe = Number(probeSymbolic(result, x).toPrecision(10)).toString();
  } catch {
    probe = "Unavailable at this point";
  }
  return (
    <section className="symbolic-inspector" aria-label="Symbolic result inspector">
      <strong>Native · Exact · Real x</strong>
      <output aria-label="Command result">{result.display}</output>
      <div className="native-examples">
        {result.head === "D" && (
          <label>
            Derivative order
            <select
              value={result.order}
              onChange={(e) => {
                const order = Number(e.target.value);
                const body = result.source.slice(result.source.indexOf("[") + 1, result.source.indexOf(","));
                rerun("D[" + body + "," + (order === 1 ? "x" : "{x," + order + "}") + "]");
              }}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Probe x = {x}
          <input
            type="range"
            min="-5"
            max="5"
            step=".1"
            value={x}
            aria-label="Symbolic probe"
            onChange={(e) => setX(Number(e.target.value))}
          />
        </label>
      </div>
      <p>
        Numerical value at x = {x} · <strong>{probe}</strong>
      </p>
      {onCell &&
        (draft ? (
          <button type="button" onClick={() => onCell(draft)}>
            Add command to notebook
          </button>
        ) : (
          <p>Notebook supports bounded polynomial expansion, first derivatives and indefinite integrals.</p>
        ))}
      <details>
        <summary>Inspect calculation</summary>
        <p>
          {entry.syntax} · {entry.operation ?? entry.id} · v{entry.version}
        </p>
        <p>
          Input <code>{result.input}</code>
        </p>
        <p>Rules used · {result.rules.join(", ")}</p>
        <pre>{JSON.stringify(result.expression.root, null, 2)}</pre>
      </details>
    </section>
  );
}
