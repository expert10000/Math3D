import { C, exp, sin, type Complex } from "./complexArithmetic";
import { rhHardy, rhLogGamma } from "./rhHardy";
import { rhExactReal } from "./rhPowers";
import { rhPrimeFunctions, RH_PRIME_LIMIT } from "./rhPrimes";
import { rhReflect, rhSymmetry } from "./rhSymmetry";
import { rhZeroEnclosures } from "./rhZeroEvidence";
import { rhZeta } from "./rhZeta";

export type RHPrecisionProbe = Readonly<{
  format: "math3d.rh-precision-probe"; version: 1; provider: "mpmath 1.3.0";
  digits: number; sigma: string; t: string; re: string; im: string;
}>;

export function validRHPrecisionProbe(value: unknown): value is RHPrecisionProbe {
  if (!value || typeof value !== "object" || Object.keys(value).sort().join("|") !==
      "digits|format|im|provider|re|sigma|t|version") return false;
  const { format, provider, version, digits, sigma, t, re, im } = value as RHPrecisionProbe;
  const decimal = (literal: string) => typeof literal === "string" && literal.length <= digits + 16 &&
    /^[+-]?(?:\d+(?:\.\d+)?)(?:e[+-]?\d{1,4})?$/i.test(literal) && Number.isFinite(Number(literal));
  return format === "math3d.rh-precision-probe" && provider === "mpmath 1.3.0" && version === 1 &&
    [24, 50, 80, 120].includes(digits) && typeof sigma === "string" && typeof t === "string" &&
    Math.abs(rhExactReal(sigma)?.value ?? Infinity) <= 8 && Math.abs(rhExactReal(t)?.value ?? Infinity) <= 100 &&
    decimal(re) && decimal(im);
}

type RHCandidateRow = Readonly<{ id: string; re: string; im: string }>;
type GridCell = { sigma: string; t: string } & ({ status: "pole" } | { status: "ok"; re: string; im: string });
export type RHPrecisionGrid = {
  format: "math3d.rh-precision-grid"; version: 1; provider: "mpmath 1.3.0"; evidence: "numerical";
  size: number; digits: number; bounds: string[]; cells: GridCell[];
};

export function validRHPrecisionGrid(input: unknown): input is RHPrecisionGrid {
  if (!input || typeof input !== "object") return false;
  const g = input as RHPrecisionGrid;
  if (Object.keys(g).length !== 8 || g.format !== "math3d.rh-precision-grid" || g.version !== 1 ||
      g.provider !== "mpmath 1.3.0" || g.evidence !== "numerical" || ![24,50,80,120].includes(g.digits) ||
      !Number.isInteger(g.size) || g.size < 2 || g.size > 17 || !Array.isArray(g.cells) ||
      g.cells.length !== g.size ** 2 || !Array.isArray(g.bounds) || g.bounds.length !== 4) return false;
  const [a,b,c,d] = g.bounds.map(v => typeof v === "string" ? rhExactReal(v) : null);
  if (!a || !b || !c || !d || !(a.value >= -8 && b.value <= 8 && a.value < b.value &&
      c.value >= -100 && d.value <= 100 && c.value < d.value)) return false;
  type Rational = NonNullable<ReturnType<typeof rhExactReal>>;
  const onAxis = (literal: string, start: Rational, end: Rational, index: number) => {
    const r = typeof literal === "string" && rhExactReal(literal);
    const i = BigInt(index), n = BigInt(g.size - 1);
    return r && r.numerator * n * start.denominator * end.denominator === r.denominator *
      ((n - i) * start.numerator * end.denominator + i * end.numerator * start.denominator);
  };
  return g.cells.every((cell, i) => {
    if (!cell || !onAxis(cell.sigma, a, b, i % g.size) || !onAxis(cell.t, d, c, Math.floor(i / g.size))) return false;
    const real = rhExactReal(cell.sigma)!, imaginary = rhExactReal(cell.t)!;
    if (real.numerator === real.denominator && imaginary.numerator === 0n)
      return cell.status === "pole" && Object.keys(cell).length === 3;
    return cell.status === "ok" && Object.keys(cell).length === 5 && validRHPrecisionProbe({
      format: "math3d.rh-precision-probe", version: 1, provider: g.provider, digits: g.digits,
      sigma: cell.sigma, t: cell.t, re: cell.re, im: cell.im,
    });
  });
}
export type RHCandidateSource = Readonly<{
  format: "math3d.rh-candidates";
  version: 1;
  source: string;
  rows: readonly RHCandidateRow[];
}>;

export function validRHCandidateSource(value: unknown): value is RHCandidateSource {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 4) return false;
  const { format, version, source, rows } = value as RHCandidateSource;
  if (format !== "math3d.rh-candidates" || version !== 1 || typeof source !== "string" ||
      !source.trim() || source.length > 256 || !Array.isArray(rows) || rows.length < 1 || rows.length > 256) return false;
  const ids = new Set<string>();
  const coordinates = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Object.keys(row).length !== 3 ||
        typeof row.id !== "string" || !/^[a-zA-Z0-9._-]{1,64}$/.test(row.id) || ids.has(row.id) ||
        typeof row.re !== "string" || typeof row.im !== "string") return false;
    const re = rhExactReal(row.re), im = rhExactReal(row.im);
    if (!re || !im || Math.abs(re.value) > 8 || Math.abs(im.value) > 100) return false;
    const key = re.numerator + "/" + re.denominator + ":" + im.numerator + "/" + im.denominator;
    if (coordinates.has(key)) return false;
    ids.add(row.id);
    coordinates.add(key);
  }
  return true;
}

export function rhCandidateResidual(row: RHCandidateRow) {
  return rhZeta(C(rhExactReal(row.re)!.value, rhExactReal(row.im)!.value)).sample;
}

export function rhGramPoint(index: number) {
  if (!Number.isSafeInteger(index) || index < -1 || index > 70) return null;
  const at = (t: number) => rhLogGamma(C(.25, t / 2))!.im - t / 2 * Math.log(Math.PI);
  const target = Math.PI * index;
  let lo = 7, hi = 200;
  if (at(lo) >= target || at(hi) <= target) return null;
  for (let n = 0; n < 48; n++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < target) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  const { hardy, leakage } = rhHardy(t);
  return { index, t, thetaResidual: at(t) - target, hardy, leakage,
    gramSign: hardy.status === "ok" ? (index % 2 === 0 ? 1 : -1) * hardy.value.re > 0 : null };
}

export function rhExplicitPsi(x: number, terms: number, smoothing = false) {
  if (!Number.isFinite(x) || x < 1.01 || x > RH_PRIME_LIMIT || !Number.isSafeInteger(terms) || terms < 0 || terms > 6)
    return null;
  const { totals, jump } = rhPrimeFunctions(x);
  const exactEvents = jump ? (jump.left.psi + jump.right.psi) / 2 : totals.psi;
  const elementary = x - Math.log(2 * Math.PI) - .5 * Math.log1p(-1 / (x * x));
  const logX = Math.log(x);
  let sum = 0;
  for (const [i,row] of rhZeroEnclosures("0", "100").slice(0, terms).entries()) {
    const t = (Number(row.lower) + Number(row.upper)) / 2;
    const phase = t * logX;
    const weight = smoothing ? (terms - i) / (terms + 1) : 1;
    sum += weight * 2 * Math.sqrt(x) * (.5 * Math.cos(phase) + t * Math.sin(phase)) / (.25 + t * t);
  }
  return { measuredPsi: exactEvents, approximation: elementary - sum, finiteZeroPairs: terms, atJump: !!jump };
}

export function rhFunctionalFactors(s: Complex) {
  const reflected = rhReflect(s);
  return {
    sine: sin(C(Math.PI * s.re / 2, Math.PI * s.im / 2)),
    logGammaHalf: rhLogGamma(C(s.re / 2, s.im / 2)),
    logGammaReflected: rhLogGamma(reflected),
    piFactor: exp(C(-s.re / 2 * Math.log(Math.PI), -s.im / 2 * Math.log(Math.PI))),
    ...rhSymmetry(s),
  };
}
