import {
  COMPLEX_DECIMAL_LITERAL_PATTERN,
  LEGACY_COMPLEX_EXPRESSION_PARSER_VERSION,
  parseComplexExpressionAst,
} from "@math3d/core";
import { compileExpression } from "./expression";
import { C } from "./complex";
import { compileComplexExpression } from "./complexExpr";
import type { ComplexMapInputMode } from "./complexMapSweep";

const FUNC_NAMES = ["sin", "cos", "tan", "asin", "acos", "atan", "sqrt", "abs", "log", "exp", "min", "max"];

const normalizeExpr = (src: string) => {
  let out = src.trim();
  if (!out) return out;
  out = out.replace(/Math\./g, "");
  out = out.replace(/\bPI\b/g, "pi").replace(/\bE\b/g, "e");
  const funcRegex = new RegExp(`\\b(${FUNC_NAMES.join("|")})\\b`, "gi");
  out = out.replace(funcRegex, (m) => m.toLowerCase());
  const funcNoParen = new RegExp(
    `\\b(${FUNC_NAMES.join("|")})\\s+(-?\\s*[A-Za-z_][A-Za-z0-9_]*|-?\\s*\\d*\\.?\\d+)`,
    "g"
  );
  out = out.replace(funcNoParen, (_m, fn, arg) => `${fn}(${String(arg).replace(/\\s+/g, "")})`);
  return out;
};

const compileUv = (src: string, label: string) => {
  const trimmed = normalizeExpr(src);
  if (!trimmed) return { error: `${label} expression is empty.` as string };
  const res = compileExpression(trimmed, ["u", "v"]);
  if (res.error) return { error: `${label}: ${res.error.message} (col ${res.error.col})` as string };
  const fn = res.fn!;
  const vars = { u: 0, v: 0 };
  return {
    fn: (u: number, v: number) => {
      vars.u = u;
      vars.v = v;
      const val = fn(vars);
      return Number.isFinite(val) ? val : NaN;
    },
  };
};

export const normalizeComplexFunctionExpr = (src: string) => {
  let out = src.trim();
  if (!out) return out;
  out = out.replace(/^f\s*\(\s*z\s*\)\s*=\s*/i, "");
  out = out.replace(/^w\s*=\s*/i, "");
  out = out.replace(/Math\./g, "");
  out = out.replace(/\bPI\b/g, "pi").replace(/\bE\b/g, "e");
  const complexFuncs = ["sin", "cos", "tan", "exp", "log", "sqrt", "abs"];
  const funcRegex = new RegExp(`\\b(${complexFuncs.join("|")})\\b`, "gi");
  out = out.replace(funcRegex, (m) => m.toLowerCase());
  // Keep a malformed decimal suffix inside the call so the tokenizer diagnoses it.
  const numericArgument = `${COMPLEX_DECIMAL_LITERAL_PATTERN}(?:\\.[\\d.]*)?`;
  const funcNoParen = new RegExp(
    `\\b(${complexFuncs.join("|")})\\s+(-?\\s*(?:[A-Za-z_][A-Za-z0-9_]*|${numericArgument}))`,
    "g"
  );
  out = out.replace(funcNoParen, (_m, fn, arg) => `${fn}(${String(arg).replace(/\\s+/g, "")})`);
  const funcCompactIdent = new RegExp(`\\b(${complexFuncs.join("|")})(z|u|v|pi|e|i)\\b`, "g");
  out = out.replace(funcCompactIdent, "$1($2)");
  return out;
};

export function parseComplexMapPreviewSource(source: string, inputMode: ComplexMapInputMode) {
  // Lift separately entered Re/Im components with the same literal grammar as their real evaluator.
  return inputMode === "fz"
    ? parseComplexExpressionAst(normalizeComplexFunctionExpr(source))
    : parseComplexExpressionAst(source, undefined, LEGACY_COMPLEX_EXPRESSION_PARSER_VERSION);
}

export const compileComplexMapExpressions = (
  reExpr: string,
  imExpr: string,
  options?: { inputMode?: ComplexMapInputMode; fExpr?: string }
) => {
  const inputMode: ComplexMapInputMode = options?.inputMode === "fz" ? "fz" : "reim";
  if (inputMode === "fz") {
    const fExpr = normalizeComplexFunctionExpr(options?.fExpr ?? "");
    if (!fExpr) return { error: "f(z) expression is empty." as string };
    const compiled = compileComplexExpression(fExpr, ["z", "u", "v"]);
    if (compiled.error || !compiled.fn) {
      const err = compiled.error;
      return {
        error: `f(z): ${err?.message ?? "Parse error"}${err ? ` (col ${err.col})` : ""}`,
      };
    }
    let hasCache = false;
    let cacheU = NaN;
    let cacheV = NaN;
    let cacheRe = NaN;
    let cacheIm = NaN;
    const evalF = (u: number, v: number) => {
      if (hasCache && u === cacheU && v === cacheV) return { re: cacheRe, im: cacheIm };
      const w = compiled.fn!({ z: C(u, v), u, v });
      cacheU = u;
      cacheV = v;
      cacheRe = Number.isFinite(w.re) ? w.re : NaN;
      cacheIm = Number.isFinite(w.im) ? w.im : NaN;
      hasCache = true;
      return { re: cacheRe, im: cacheIm };
    };
    return {
      reFn: (u: number, v: number) => evalF(u, v).re,
      imFn: (u: number, v: number) => evalF(u, v).im,
    };
  }
  const reRes = compileUv(reExpr, "Re(w)");
  if (reRes.error) return { error: reRes.error as string };
  const imRes = compileUv(imExpr, "Im(w)");
  if (imRes.error) return { error: imRes.error as string };
  return { reFn: reRes.fn!, imFn: imRes.fn! };
};

