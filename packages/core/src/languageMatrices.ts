import { LanguageError, type SyntaxNode } from "./languageParser";
import { lowerLanguage } from "./languageLowering";
import { print } from "./nativeSymbolicCommands";
import type { ScientificValue } from "./languageValues";
import * as la from "./mathematicalLinearAlgebra";
import { solveNumericLinearSystem } from "./mathematicalNumericLinearAlgebra";
import type { MathematicalExactValue as Q } from "./mathematicalExactArithmetic";
import { runNumericCommand } from "./nativeNumericCommands";

const supported = new Set([
  "Dot",
  ".",
  "Transpose",
  "IdentityMatrix",
  "Inverse",
  "LinearSolve",
  "MatrixRank",
  "Det",
]);
type Operand = la.MathematicalExactMatrix | la.MathematicalExactVector | Q;
const matrix = (a: Operand): a is la.MathematicalExactMatrix => "type" in a && a.type.kind === "matrix";
const vector = (a: Operand): a is la.MathematicalExactVector => "type" in a && a.type.kind === "vector";
function product(a: Operand, b: Operand) {
  if (matrix(a) && matrix(b)) return la.multiplyMathematicalMatrices(a, b);
  if (matrix(a) && vector(b)) return la.multiplyMathematicalMatrixVector(a, b);
  if (vector(a) && matrix(b))
    return la.multiplyMathematicalMatrixVector(la.transposeMathematicalMatrix(b), a);
  if (vector(a) && vector(b)) return la.dotMathematicalVectors(a, b);
  throw Error("Dot requires vectors or matrices");
}
function contains(n: SyntaxNode, predicate: (s: SyntaxNode) => boolean): boolean {
  return predicate(n) || n.args.some((c) => contains(c, predicate));
}
export function matrixCommand(
  n: SyntaxNode,
  render: (t: SyntaxNode) => string,
  signal?: AbortSignal,
): ScientificValue | undefined {
  if (!supported.has(n.text) || (n.kind !== "call" && n.kind !== "binary")) return;
  // Complex quantum operators retain their native machine evaluator.
  if (contains(n, (t) => t.kind === "call" && !supported.has(t.text) && t.text !== "Rational")) return;
  const head = n.text === "." ? "Dot" : n.text;
  if (contains(n, (t) => t.kind === "decimal" || ["Pi", "E", "I"].includes(t.text))) {
    if (head !== "LinearSolve") return;
    const [a, b] = n.args;
    const result = solveNumericLinearSystem(
      runNumericCommand(render(a)) as number[][],
      runNumericCommand(render(b)) as number[],
      { signal },
    );
    const { solution, status, reason, residual, method, reciprocalConditionEstimate, work } = result;
    if (!solution || !["near-singular", "value"].includes(status))
      throw new LanguageError(status === "singular" ? "LANG006" : "LANG005", reason, n.span);
    return {
      kind: "Scientific",
      head,
      precision: "binary64",
      display: "{" + solution.join(",") + "}",
      data: solution,
      evidence: {
        status,
        method,
        residual,
        reciprocalConditionEstimate,
        work,
        warning: status === "near-singular" ? reason : null,
      },
    };
  }
  const evidence: Record<string, unknown> = { method: "rational arithmetic" };
  function read(t: SyntaxNode): Operand {
    const [a, b] = t.args;
    if (t.text === "IdentityMatrix") {
      if (a.kind !== "integer" || Number(a.text) > 16) throw Error("Use dimension 1 through 16");
      return la.identityMathematicalMatrix(Number(a.text));
    }
    if (t.text === "." || t.text === "Dot") return t.args.map(read).reduce(product);
    if (!supported.has(t.text)) {
      const [literal] = lowerLanguage(render(t));
      if (literal.kind !== "math" || literal.ast.root.kind !== "list")
        throw Error("Expected an exact matrix or vector");
      const rows = literal.ast.root.args;
      if (rows.length > 16 || rows.some((r) => r.kind === "list" && r.args.length > 16))
        throw Error("Matrix dimension exceeds 16");
      return rows[0]?.kind === "list"
        ? la.createExactMathematicalMatrix(rows.map((r) => (r.kind === "list" ? r.args : [])))
        : la.createExactMathematicalVector(rows);
    }
    const m = read(a);
    if (!matrix(m)) throw Error("Expected a matrix");
    if (t.text === "Transpose") return la.transposeMathematicalMatrix(m);
    if (t.text === "LinearSolve") {
      const rhs = read(b);
      if (!vector(rhs)) throw Error("Expected right hand side vector");
      const s = la.solveMathematicalLinearSystem(m, rhs);
      if (s.status !== "unique" || !s.particular)
        throw new LanguageError(s.status === "limit" ? "LANG010" : "LANG006", s.status, t.span);
      Object.assign(evidence, {
        status: s.status,
        rank: s.rank,
        residual: s.residual?.values.map((v) => print(v)),
        work: s.usage.work,
      });
      return s.particular;
    }
    if (t.text === "Inverse") {
      const r = la.invertMathematicalMatrix(m);
      if (!r.inverse) throw new LanguageError(r.status === "limit" ? "LANG010" : "LANG006", r.status, t.span);
      return r.inverse;
    }
    if (t.text === "MatrixRank") {
      const r = la.rankMathematicalMatrix(m);
      if (r.rank === null) throw new LanguageError("LANG010", "Rank budget exceeded", t.span);
      return { kind: "integer", value: String(r.rank) };
    }
    const d = la.determinantMathematicalMatrix(m);
    if (!d.value) throw new LanguageError("LANG010", "Determinant budget exceeded", t.span);
    return d.value;
  }
  const result = read(n);
  const format = (values: readonly Q[]) => "{" + values.map((v) => print(v)).join(",") + "}";
  const display = matrix(result)
    ? "{" + result.values.map(format).join(",") + "}"
    : vector(result)
      ? format(result.values)
      : print(result);
  return { kind: "Scientific", head, precision: "exact", display, data: result, evidence };
}
