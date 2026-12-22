import { planCommand, runGraphCommand, structuralHash } from "@math3d/core";
import { graphReview } from "./graphReview";
import { parseOperation } from "./mathProviders";

export const graphOperations = {
  differentiate: "D",
  integrate: "Integrate",
  factor: "Factor",
} as const;
export type GraphOperation = keyof typeof graphOperations;

export function graphPlot(formula: string, lo: string, hi: string) {
  return "Plot[" + formula + ",{x," + lo + "," + hi + "}]";
}

// Plot owns the grammar, local variable binding and Graph draft validation.
// Retain the original decimal bounds for exact endpoint evaluation.
export function graphInput(command: string) {
  const source = command.trim();
  const match =
    /^Plot\s*\[([\s\S]+),\s*\{\s*x\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\}\s*\]$/.exec(
      source,
    );
  if (!match)
    throw Error(
      "Use Plot[f,{x,a,b}] with decimal or integer bounds and no options.",
    );
  planCommand({ head: "Plot", arity: 2 });
  const plot = runGraphCommand(source);
  if (plot.layers.length !== 1 || match[1].trim().startsWith("{"))
    throw Error("Select one real function of x.");
  const result = graphReview(plot, 0, "#176bc1");
  if (!result.value || result.value.review.kind !== "explicit")
    throw Error(result.error || "Expected a function.");
  const { draft } = result.value.review;
  const [, body, lo, hi] = match;
  if (
    [lo, hi].some(
      (s) =>
        Number(s).toString() !==
        s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""),
    )
  )
    throw Error("Use decimal bounds that round-trip through Graph.");
  return { source, body: body.trim(), lo, hi, draft };
}
export function graphIntent(command: string, operation: GraphOperation) {
  const input = graphInput(command);
  const head = graphOperations[operation];
  planCommand({ head, arity: operation === "factor" ? 1 : 2 });
  const request = parseOperation(input.draft.expression, operation, "real");
  const { body, lo, hi } = input;
  const calculation =
    head +
    "[" +
    body +
    (operation === "differentiate"
      ? ",x"
      : operation === "integrate"
        ? ",{x," + lo + "," + hi + "}"
        : "") +
    "]";
  return {
    input,
    request,
    calculation,
    key: structuralHash({
      request,
      lo,
      hi,
      expression: input.draft.expression,
    }),
  };
}
export type GraphIntent = ReturnType<typeof graphIntent>;
