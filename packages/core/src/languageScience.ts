import { hermitianSpectrum, spectralExponential } from "./spectralDynamics";
import { parseLanguage } from "./languageParser";
import type { ScientificValue } from "./languageValues";
import { runNumericCommand } from "./nativeNumericCommands";
export const scienceCommands = new Map<string, [string, string, number, string]>([
  // examples
  ["Eigensystem", ["H", "{{2,1},{1,2}}", 1, "Hermitian matrices, descending absolute eigenvalue"]],
  ["Eigenvectors", ["H", "PauliMatrix[2]", 1, "Hermitian matrices, eigenvectors in rows"]],
  ["MatrixExp", ["H", "DiagonalMatrix[{0,1}]", 1, "Hermitian, maximum absolute row sum 64"]],
]);
export function scienceCommand(source: string, signal?: AbortSignal): ScientificValue {
  const parsed = parseLanguage(source),
    n = parsed.root.args[0],
    head = n.text,
    spec = scienceCommands.get(head);
  if (!spec || n.kind !== "call" || parsed.root.args.length !== 1 || spec[2] !== n.args.length)
    throw Error("Invalid scientific signature");
  if (signal?.aborted) throw Error("LANG010 Cancelled");
  const raw = (i: number) => source.slice(n.args[i].span.start, n.args[i].span.end);
  const arg = (i: number) => {
    const v = runNumericCommand(raw(i));
    return Array.isArray(v)
      ? v.map((r) => (Array.isArray(r) ? r.map((x) => (typeof x === "number" ? x : x.complex)) : r))
      : v;
  };
  const num = (i: number) => {
    const v = arg(i);
    if (typeof v !== "number" || !Number.isFinite(v)) throw Error("Expected finite scalar");
    return v;
  };
  function result(
    data: unknown,
    evidence: Record<string, unknown> = {},
    precision: "exact" | "binary64" = "binary64",
  ): ScientificValue {
    return {
      kind: "Scientific",
      head,
      precision,
      display: JSON.stringify(data),
      data,
      evidence: {
        source,
        method: head + "/1",
        domain: spec![3],
        ...(precision === "binary64" ? { complexEncoding: "[real,imaginary] for complex entries" } : {}),
        ...evidence,
      },
    };
  }
  switch (head) {
    // handlers
    case "Eigensystem":
    case "Eigenvectors": {
      const s = hermitianSpectrum(arg(0)),
        order = s.values.map((_, i) => i).sort((a, b) => Math.abs(s.values[b]) - Math.abs(s.values[a]));
      const values = order.map((i) => s.values[i]),
        vectors = order.map((i) => s.vectors.map((row) => row[i]));
      return result(head === "Eigenvectors" ? vectors : [values, vectors], {
        residual: s.residual,
        orthogonality: s.orthogonality,
        ordering: "descending absolute eigenvalue, basis within a repeated eigenspace is arbitrary",
      });
    }
    case "MatrixExp": {
      const e = spectralExponential(arg(0), 1);
      return result(e.matrix, { relativeError: e.relativeError, squarings: e.squarings });
    }
    default:
      throw Error("Unsupported scientific operation");
  }
}
