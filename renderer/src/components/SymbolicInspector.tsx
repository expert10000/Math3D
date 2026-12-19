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
  const entry = exploreCommands(result.head).find((d) => d.head === result.head);
  const variable = result.expression.symbols.some((s) => s.id === "x");
  const draft = notebookDraft(result);
  let probe: string;
  try {
    probe = Number(probeSymbolic(result, x).toPrecision(10)).toString();
  } catch {
    probe = "Unavailable at this point";
  }
  return (
    <section className="symbolic-inspector" aria-label="Symbolic result inspector">
      <strong>
        Native · Exact{variable ? " · Real x" : ""}
        {result.assumption && " · " + result.assumption}
      </strong>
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
        {result.head === "Simplify" && (
          <label>
            Assumption
            <select
              value={result.assumption ?? "real"}
              onChange={(event) => {
                const condition = event.target.value;
                const original = result.source
                  .slice(result.source.indexOf("[") + 1, result.source.lastIndexOf("]"))
                  .split(",")[0];
                rerun("Simplify[" + original + (condition === "real" ? "" : "," + condition) + "]");
              }}
            >
              <option value="real">Real x</option>
              <option value="x>0">x &gt; 0</option>
              <option value="x>=0">x ≥ 0</option>
            </select>
          </label>
        )}
        {variable && (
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
        )}
      </div>
      <p>
        {variable ? "Numerical value at x = " + x : "Numerical approximation"} · <strong>{probe}</strong>
      </p>
      {onCell &&
        (draft ? (
          <button type="button" onClick={() => onCell(draft)}>
            Add command to notebook
          </button>
        ) : (
          <p>Notebook accepts polynomial Factor, Simplify, Expand, first derivatives and indefinite integrals without extra assumptions.</p>
        ))}
      <details>
        <summary>Inspect calculation</summary>
        <p>
          {entry
            ? entry.syntax + " · " + (entry.operation ?? entry.id) + " · v" + entry.version
            : "Exact arithmetic · MathematicalAst v1"}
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
