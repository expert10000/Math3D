import { planLanguage, runNativeCommand, type NativeSymbolicValue } from "@math3d/core";
import { validRequest } from "@math3d/core/mathExecution";
import type { LabInput } from "./kernelLab";
import { parseOperation } from "./mathProviders";

/** Keep the operation editable. Never substitute the result for an unsupported operation. */
export function notebookDraft(value: NativeSymbolicValue): LabInput | null {
  if (value.assumption) return null;
  const method =
    value.head === "Factor"
      ? "factor"
      : value.head === "Simplify"
        ? "simplify"
        : value.head === "D" && value.order === 1
          ? "differentiate"
          : value.head === "Expand"
            ? "expand"
            : value.head === "Integrate" && !value.source.includes("{")
              ? "integrate"
              : null;
  if (!method || value.input.length > 2048) return null;
  try {
    const request = parseOperation(value.input, method, "real");
    if (request.outer || !validRequest("native", request)) return null;
    return { text: value.input, method, domain: "real" };
  } catch {
    return null;
  }
}

export function commandNotebookCell(source: string) {
  const plan = planLanguage(source);
  if (plan.status !== "ready" || plan.steps.some((s) => s.effect !== "pure"))
    throw Error(plan.diagnostics[0]?.message ?? "Use a pure polynomial command.");
  const value = runNativeCommand(source);
  const draft =
    value && typeof value === "object" && "kind" in value && value.kind === "Symbolic"
      ? notebookDraft(value)
      : null;
  if (!draft)
    throw Error(
      "Use Factor, Simplify, Expand, a first derivative or an indefinite integral of a polynomial in x within notebook limits.",
    );
  return draft;
}
