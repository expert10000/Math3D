import { compileRealNumericPreview } from "@math3d/core";
import { nativeNumericPreviewEnabled } from "./nativeNumericPreviewFlag";
import { compileExpression } from "./expression";

/** A viewer-only adapter: keep the original parser result and select a native plan once. */
export function compileSurfacePreviewExpression(source: string, variables: string[], nativePreview = nativeNumericPreviewEnabled) {
  const legacy = compileExpression(source, variables);
  if (!legacy.fn || !nativePreview) return { ...legacy, previewEvaluator: "legacy" as const };
  const plan = compileRealNumericPreview(source, variables);
  if (!plan) return { ...legacy, previewEvaluator: "legacy-fallback" as const };
  return { ...legacy, previewEvaluator: "native-binary64" as const, fn: (bindings: Record<string, number>) => {
    const result = plan.evaluate(bindings);
    return result.status === "value" && typeof result.value === "number" ? result.value : Number.NaN;
  } };
}

/** Surface editors, viewers and tessellators retain the same mathematical dialect. */
export function compileSurfaceCoordinate(
  expression: string | undefined,
  fallback: (u: number, v: number) => number,
  nativePreview = nativeNumericPreviewEnabled,
): (u: number, v: number) => number {
  const source = expression?.trim();
  if (!source) return fallback;
  const compiled = compileSurfacePreviewExpression(source, ["u", "v"], nativePreview);
  if (!compiled.fn) return () => Number.NaN;
  const bindings = { u: 0, v: 0 };
  return (u, v) => {
    bindings.u = u; bindings.v = v;
    const value = compiled.fn!(bindings);
    return Number.isFinite(value) ? value : Number.NaN;
  };
}
