import { LanguageError, type SyntaxNode } from "./languageParser";
import type { ScientificValue } from "./languageValues";
import { lowerLanguage } from "./languageLowering";
import { integrateMathematicalNumeric } from "./mathematicalQuadrature";
import { exactCommandValue } from "./nativeSymbolicCommands";
import { constant } from "./nativePlotSyntax";
import { parseLanguage } from "./languageParser";

export function calculus(
  n: SyntaxNode,
  render: (arg: SyntaxNode) => string,
  signal?: AbortSignal,
  maxEvaluations = 2048,
) {
  const [body, range] = n.args;
  const unsupported = (message: string): never => {
    throw new LanguageError("LANG004", message, n.span);
  };
  if (n.text === "Limit") {
    const [lhs, rhs] = body.args;
    if (
      range.text === "->" &&
      range.args[0].text === "x" &&
      range.args[1].kind === "integer" &&
      range.args[1].text === "0" &&
      body.text === "/" &&
      lhs.text === "Sin" &&
      lhs.args[0]?.kind === "symbol" &&
      lhs.args[0].text === "x" &&
      rhs.kind === "symbol" &&
      rhs.text === "x"
    )
      return { ...exactCommandValue("1", "Limit"), rules: ["two-sided real sine limit at zero"] };
    return unsupported("Only Limit[Sin[x]/x,x->0] is supported");
  }
  const [variable, a, b] = range.args;
  if (range.kind !== "list" || range.args.length !== 3 || variable.kind !== "symbol" || variable.text !== "x")
    return unsupported("Use {x,lower,upper}");
  // Reject variable denominators, noninteger powers and branch cuts before sampling.
  function smooth(t: SyntaxNode): boolean {
    if (t.kind === "call" && !["Sin", "Cos", "Exp", "Rational"].includes(t.text)) return false;
    if (t.text === "/" && !["integer", "decimal"].includes(t.args[1].kind)) return false;
    if (t.text === "^" && (t.args[1].kind !== "integer" || Number(t.args[1].text) > 32)) return false;
    return t.args.every(smooth);
  }
  const expression = render(body);
  if (!smooth(parseLanguage(expression).root.args[0]))
    return unsupported("Use a smooth finite integrand without variable denominators");
  const [v] = lowerLanguage(expression, { symbols: [{ id: "x", name: "x" }] });
  if (v.kind !== "math" || v.shape.length || v.ast.symbols.some((s) => s.id !== "x"))
    return unsupported("Expected a scalar in x");
  const endpoint = (t: SyntaxNode) => constant(parseLanguage(render(t)).tokens.map((t) => t.text));
  const result = integrateMathematicalNumeric(
    {
      expression: v.ast,
      variableId: "x",
      settings: {
        method: "adaptive-simpson",
        lower: endpoint(a),
        upper: endpoint(b),
        absoluteTolerance: 1e-10,
        maxEvaluations,
      },
    },
    { signal },
  );
  const { value, status, reason, method, orientation, evaluations, errorEstimate, precision, tolerance } =
    result;
  if (value === null || status !== "converged")
    throw new LanguageError(
      status === "cancelled" || status === "unconverged" ? "LANG010" : "LANG005",
      status + " · " + reason,
      n.span,
    );
  return {
    kind: "Scientific",
    head: n.text,
    precision,
    display: String(value),
    data: value,
    evidence: {
      status,
      method,
      orientation,
      evaluations,
      errorEstimate,
      tolerance,
      assumptions: "smooth real integrand on the closed finite interval",
    },
  } satisfies ScientificValue;
}
