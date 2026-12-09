import { compileExpression } from "./expression";

/** Surface editors, viewers and tessellators use the same mathematical dialect. */
export function compileSurfaceCoordinate(
  expression: string | undefined,
  fallback: (u: number, v: number) => number,
): (u: number, v: number) => number {
  const source = expression?.trim();
  if (!source) return fallback;
  const compiled = compileExpression(source, ["u", "v"]);
  if (!compiled.fn) return () => Number.NaN;
  const bindings = { u: 0, v: 0 };
  return (u, v) => {
    bindings.u = u; bindings.v = v;
    const value = compiled.fn!(bindings);
    return Number.isFinite(value) ? value : Number.NaN;
  };
}
