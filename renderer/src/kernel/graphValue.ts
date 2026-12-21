import {
  makeExactRational,
  exactMathematicalDecimal,
  addExact,
  multiplyExact,
  subtractExact,
  type MathematicalExactValue as Q,
} from "@math3d/core";
import type { GraphIntent } from "./graphIntent";
import { normalizeOutput } from "./mathProviders";
import { verificationRecord } from "./mathVerification";

export function rationalValue(text: string) {
  const [n, d = "1"] = text.split("/");
  return makeExactRational(n, d);
}
export function exactText(q: Q) {
  return q.kind === "integer"
    ? q.value
    : q.numerator + (q.denominator === "1" ? "" : "/" + q.denominator);
}
export function evaluateRow(row: string[], x: Q) {
  return row.reduceRight<Q>(
    (acc, c) => addExact(multiplyExact(acc, x), rationalValue(c)),
    rationalValue("0"),
  );
}
export function polynomialText(row: string[]) {
  const terms = row.flatMap((c, i) => {
    const v = exactText(rationalValue(c));
    if (v === "0") return [];
    const a = v.replace(/^-/, "");
    const power = i === 1 ? "x" : "x^" + i;
    return [
      (v.startsWith("-") ? "-" : "+") +
        (i === 0 ? a : (a === "1" ? "" : a + "*") + power),
    ];
  });
  return terms.reverse().join("").replace(/^\+/, "") || "0";
}

// Recheck the wire value even for a replay. No result string is executable.
export function graphValue(intent: GraphIntent, raw: unknown) {
  const { request, input } = intent;
  const output = normalizeOutput(request, raw);
  const evidence = verificationRecord(request, output, "graph-review");
  if (evidence.check.status !== "proven") throw Error(evidence.check.detail);
  if (request.method === "factor") {
    const factors = output.value as string[][];
    const value = factors.map((f) => "(" + polynomialText(f) + ")").join("*");
    return { value, expression: value, factors, evidence };
  }
  if (request.outer) {
    const p = output.value as {
      multiplier: string[];
      argument: string[];
      factor: string;
    };
    const expression =
      "(" +
      polynomialText(p.multiplier) +
      ")*" +
      p.factor +
      "(" +
      polynomialText(p.argument) +
      ")";
    return { expression, value: expression, evidence };
  }
  const row = output.value as string[];
  const expression = polynomialText(row);
  const at = (s: string) => evaluateRow(row, exactMathematicalDecimal(s));
  const value =
    request.method === "integrate"
      ? exactText(subtractExact(at(input.hi), at(input.lo)))
      : expression;
  return { expression, value, evidence };
}
