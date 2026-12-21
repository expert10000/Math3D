import { parseMathematicalExpression } from "./mathematicalParser";
import { compileMathematicalNumericExpression } from "./mathematicalNumericEvaluator";

export function sectionFormula(source: string) {
  const symbols = ["x", "y"].map((id) => ({ id, name: id }));
  const parsed = parseMathematicalExpression(source, symbols);
  if (!parsed.ok) throw Error(parsed.diagnostic.message);
  return compileMathematicalNumericExpression(parsed.ast);
}
function jet(f: string, x: number, y: number, order: 1 | 2 = 2) {
  const d = sectionFormula(f).differentiate({ x, y }, ["x", "y"], { order });
  if (d.status !== "value") throw Error(d.diagnostic.message);
  return d;
}
export function jacobianXY(f: string, g: string, x: number, y: number) {
  const a = jet(f, x, y, 1),
    b = jet(g, x, y, 1);
  return { values: [a.value, b.value], jacobian: [a.gradient, b.gradient] };
}
export function inspectXY(f: string, x: number, y: number, dx = 1, dy = 0) {
  const { value, gradient, hessian } = jet(f, x, y);
  const norm = Math.hypot(dx, dy);
  if (!hessian || !Number.isFinite(norm) || !norm)
    throw Error("Expected a nonzero finite direction");
  const [[a, b], [, c]] = hessian;
  const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) || 1;
  const det = (a / scale) * (c / scale) - (b / scale) ** 2;
  const [u, v] = gradient;
  const classification =
    u !== 0 || v !== 0
      ? "regular"
      : Math.abs(det) < 1e-12
        ? "inconclusive"
        : det < 0
          ? "saddle"
          : a > 0
            ? "minimum"
            : "maximum";
  const directional = u * (dx / norm) + v * (dy / norm);
  if (!Number.isFinite(directional))
    throw Error("Directional derivative overflow");
  return {
    value,
    gradient,
    hessian,
    classification,
    directional,
    tangent: { point: [x, y, value], normal: [-u, -v, 1] },
  };
}
