import { parseComplexExpressionAst, compileComplexExpressionAstPreview, type ComplexExpressionAst } from "@math3d/core";
import type { ComplexMapSweepSpec } from "./complexMapSweep";
import type { MapValue } from "./complexMapInspection";

export type ComplexMapBranch = {
  argument: ComplexExpressionAst | null; kind: "log" | "root" | "power"; degree: number | null; angle: number;
  evaluate: (u: number, v: number) => MapValue | null;
};
export const complexMapAstSource = (node: ComplexExpressionAst): string => {
  switch (node.type) {
    case "number": return String(node.value);
    case "constant": case "variable": return node.name;
    case "unary": return `(-${complexMapAstSource(node.argument)})`;
    case "binary": return `(${complexMapAstSource(node.left)}${node.operator}${complexMapAstSource(node.right)})`;
    case "call": return `${node.name}(${complexMapAstSource(node.argument)})`;
  }
};
const constant = (node: ComplexExpressionAst): number | null => {
  if (node.type === "number") return node.value;
  if (node.type === "constant") return node.name === "pi" ? Math.PI : node.name === "e" ? Math.E : null;
  if (node.type === "unary") { const value = constant(node.argument); return value == null ? null : -value; }
  if (node.type !== "binary") return null;
  const a = constant(node.left), b = constant(node.right);
  if (a == null || b == null) return null;
  return node.operator === "+" ? a + b : node.operator === "-" ? a - b : node.operator === "*" ? a * b : node.operator === "/" ? a / b : a ** b;
};
export function getComplexMapBranches(spec: ComplexMapSweepSpec, base?: (u: number, v: number) => MapValue | null): ComplexMapBranch[] {
  const source = spec.fExpr.replace(/^\s*(?:f\s*\(\s*z\s*\)|w)\s*=\s*/i, "").replace(/Math\./g, "")
    .replace(/\bPI\b/g, "pi").replace(/\bE\b/g, "e")
    .replace(/\b(sin|cos|tan|exp|log|sqrt|abs)\b/gi, name => name.toLowerCase())
    .replace(/\b(sin|cos|tan|exp|log|sqrt|abs)(z|u|v|i|pi|e)\b/g, "$1($2)")
    .replace(/\b(sin|cos|tan|exp|log|sqrt|abs)\s+(z|u|v)\b/g, "$1($2)");
  const ast = spec.inputMode === "fz" ? parseComplexExpressionAst(source, ["z", "u", "v"]).ast : undefined;
  const branches: ComplexMapBranch[] = [];
  const add = (argument: ComplexExpressionAst | null, kind: ComplexMapBranch["kind"], degree: number | null, angle = 0) => {
    if (branches.length >= 8) return;
    const fn = argument ? compileComplexExpressionAstPreview(argument, ["z", "u", "v"]).fn : null;
    const evaluate = fn ? (u: number, v: number) => {
      const value = fn({ z: { re: u, im: v }, u, v });
      return Number.isFinite(value.re) && Number.isFinite(value.im) ? value : null;
    } : base;
    if (evaluate) branches.push({ argument, kind, degree, angle, evaluate });
  };
  const visit = (node: ComplexExpressionAst) => {
    if (node.type === "call") {
      if (node.name === "log" || node.name === "sqrt") add(node.argument, node.name === "log" ? "log" : "root", node.name === "sqrt" ? 2 : null);
      visit(node.argument);
    } else if (node.type === "binary") {
      if (node.operator === "^") {
        const exponent = constant(node.right);
        if (exponent != null && Number.isFinite(exponent) && !Number.isInteger(exponent)) {
          const degree = Array.from({ length: 11 }, (_, i) => i + 2).find(n => Math.abs(exponent * n - Math.round(exponent * n)) < 1e-9) ?? null;
          add(node.left, "power", degree);
        }
      }
      visit(node.left); visit(node.right);
    } else if (node.type === "unary") visit(node.argument);
  };
  if (ast) visit(ast);
  if (spec.mapMode === "riemann") add(ast ?? null, "root", Math.max(2, Math.round(spec.sheetCount)), spec.branchCutAngle);
  return branches;
}

/** A conservative seam: discard faces intersecting or touching the selected cut. */
export function complexMapTriangleTouchesCut(values: (MapValue | null)[], angle: number) {
  if (values.some(value => value == null)) return true;
  const c = Math.cos(angle), s = Math.sin(angle);
  const points = values.map(value => ({ re: value!.re * c + value!.im * s, im: value!.im * c - value!.re * s }));
  const epsilon = 1e-11 * Math.max(1, ...points.map(p => Math.hypot(p.re, p.im)));
  if (points.some(p => p.re <= epsilon && Math.abs(p.im) <= epsilon)) return true;
  for (let i = 0; i < 3; i++) {
    const a = points[i], b = points[(i + 1) % 3];
    if ((a.im > 0) === (b.im > 0)) continue;
    const t = a.im / (a.im - b.im);
    if (a.re + (b.re - a.re) * t <= epsilon) return true;
  }
  return false;
}
