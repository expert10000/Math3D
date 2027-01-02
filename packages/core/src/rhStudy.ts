import { C, type Complex } from "./complexArithmetic";
import { canonicalJsonStringify, sha256Checksum, structuralHash } from "./documentIdentity";
import { RH_MAX_TERMS, rhDirichletTerm, rhPartialSums } from "./rhDirichlet";
import { RH_BINARY_BITS, rhComplexPower, rhExactReal, rhRealPower, rhSample, rhUnavailable, type RHSample } from "./rhPowers";
import { rhDiscrepancy, rhEta, rhOrdinaryTail, rhPlanTail, rhZeta, RH_ZETA_METHOD } from "./rhZeta";
import { compileRHDomain, rhDomainGrid, rhZetaPointKind, type RHDomainGrid } from "./rhDomain";
import { rhHardy, rhScanHardy, type RHRootCandidate } from "./rhHardy";
import { rhEulerProduct, rhPrimeFunctions, type RHPrimeEvent } from "./rhPrimes";
import { rhSymmetry } from "./rhSymmetry";
import { rhZeroEnclosures, type RHZeroEnclosure } from "./rhZeroEvidence";
import { validRHSurfaceCamera, type RHSurfaceCamera } from "./rhViewState";
import { validRHContour, type RHContour } from "./rhContour";
import { validRHCandidateSource, validRHPrecisionProbe, type RHCandidateSource, type RHPrecisionProbe } from "./rhAdvanced";
import { validRHPrecisionGrid, type RHPrecisionGrid } from "./rhAdvanced";
import { validRHResearchSettings, type RHResearchSettings } from "./rhResearch";

export const RH_STUDIES = {
  "RH-S01": { title: "Real powers", equation: "aᵇ", method: "real-power-v1",
    scope: "Negative bases require an odd reduced denominator. The value 0⁰ is undefined." },
  "RH-S02": { title: "Complex powers", equation: "exp(w Logₖ(z))", method: "complex-logarithm-v1",
    scope: "Arg lies in (−π, π]. The negative real axis uses the upper boundary value." },
  "RH-S03": { title: "Dirichlet terms", equation: "n⁻ˢ", method: "positive-base-polar-v1",
    scope: "Each sample is one integer n. Decay of the terms alone gives no convergence test." },
  "RH-S04": { title: "Dirichlet partial sums", equation: "Sₙ(s) = Σ n⁻ˢ", method: "dirichlet-neumaier-v1",
    scope: "These are finite sums. The ordinary infinite Dirichlet series represents ζ for Re(s) > 1." },
  "RH-S05": { title: "Convergence and truncation", equation: "|ζ(s) − Sₙ(s)| ≤ N¹⁻σ/(σ−1)", method: "dirichlet-integral-tail-v1",
    scope: "The ordinary-series tail bound applies for σ > 1. Comparisons use binary64 evaluations." },
  "RH-S06": { title: "Dirichlet eta", equation: "η(s) = (1 − 2¹⁻ˢ) ζ(s)", method: "eta-euler-64-v1",
    scope: "Eta converges for σ > 0. The quotient requires a safely nonzero denominator." },
  "RH-S07": { title: "Zeta continuation", equation: "ζ(s)", method: RH_ZETA_METHOD,
    scope: "Euler–Maclaurin continuation with a simple pole at s = 1. Numerical values have no verified enclosure." },
  "RH-S08": { title: "Complex domain coloring", equation: "z ↦ f(z)", method: "controlled-complex-domain-v1",
    scope: "Color encodes phase and magnitude. Gray cells represent zero, unreliable phase or a masked sample." },
  "RH-S09": { title: "Critical strip", equation: "0 < Re(s) < 1", method: RH_ZETA_METHOD + ":grid",
    scope: "Grid coverage is finite. A small value is a numerical observation and carries no zero-free guarantee." },
  "RH-S10": { title: "Hardy Z and the critical line", equation: "Z(t) = eⁱᶿ ζ(½ + it)", method: "hardy-stirling-euler-maclaurin-v1",
    scope: "Hardy Z is real for real t. The sampled imaginary component measures numerical leakage." },
  "RH-S11": { title: "Zero candidates", equation: "Z(t) ≈ 0", method: "hardy-numerical-bisection-v1",
    scope: "Finite sign-change searches may miss even-multiplicity zeros. Every bracket and residual is numerical." },
  "RH-S12": { title: "Euler product", equation: "∏ₚ (1 − p⁻ˢ)⁻¹", method: "finite-prime-log-product-v1",
    scope: "This product has a finite cutoff. The infinite-product identity holds for σ > 1." },
  "RH-S13": { title: "Functional equation and ξ", equation: "ξ(s) = ξ(1 − s)", method: "zeta-xi-stirling-v1",
    scope: "Paired evaluations measure numerical symmetry. A reflected evaluation shares the identity it uses." },
  "RH-S14": { title: "Prime-counting functions", equation: "π(x), θ(x), ψ(x)", method: "prime-power-totals-v1",
    scope: "Counts and prime powers are discrete. Values at jumps use the right-continuous convention." },
} as const;
export type RHStudyId = keyof typeof RH_STUDIES;
export type RHFieldSettings = Readonly<{
  expression: string;
  centerRe: number;
  centerIm: number;
  width: number;
  height: number;
  size: 33 | 65 | 129;
  mode: "phase" | "re" | "im" | "modulus" | "log-modulus";
  overlays: boolean;
  adaptive?: boolean;
  refinementThreshold?: number;
  refinementDepth?: 1 | 2;
  clipHeight?: number;
  candidates?: boolean;
  slice?: "horizontal" | "vertical";
  phaseContour?: number;
}>;
export type RHStudyState = Readonly<{
  version: 1;
  id: RHStudyId;
  a: string;
  b: string;
  sigma: string;
  t: string;
  branch: number;
  start: number;
  end: number;
  selected: number;
  display: "linear" | "log";
  phase: "principal" | "unwrapped";
  view: "guided" | "full" | "native";
  sweep: "base" | "exponent" | "cut";
  connect: boolean;
  field?: RHFieldSettings;
  workspaceLayout?: Readonly<{ count: number; left: number; right: number; primary: number }>;
  surfaceVisible?: boolean;
  surfaceCamera?: RHSurfaceCamera;
  contour?: RHContour;
  candidateSource?: RHCandidateSource;
  comparisonCatalogue?: RHCandidateSource;
  gramIndex?: number;
  zeroPairs?: number;
  precisionProbe?: RHPrecisionProbe;
  precisionGrid?: RHPrecisionGrid;
  comparisonPrecisionGrid?: RHPrecisionGrid;
  precisionCamera?: RHSurfaceCamera;
  precisionDigits?: 24 | 50 | 80 | 120;
  research?: RHResearchSettings;
  familyParameters?: readonly string[];
}>;

const realPowerFamily = ["-2", "-1", "0", "1/2", "1", "2", "3"] as const;
export const rhDefaultFamily = (id: RHStudyId): readonly string[] =>
  id === "RH-S01" ? realPowerFamily : id === "RH-S03" || id === "RH-S04" ? ["1/2", "1", "2"] : [];

export function validRHFamily(id: RHStudyId, values: unknown): values is readonly string[] {
  if (!rhDefaultFamily(id).length || !Array.isArray(values) || values.length < 1 || values.length > 7 ||
      values.some(value => typeof value !== "string")) return false;
  const parsed = values.map(value => rhExactReal(value));
  return parsed.every(Boolean) && new Set(parsed.map(value => value!.numerator + "/" + value!.denominator)).size === parsed.length;
}

export function defaultRHStudy(id: RHStudyId): RHStudyState {
  if (id === "RH-S08" || id === "RH-S09") {
    const strip = id === "RH-S09";
    return { ...defaultRHStudy("RH-S07"), id, sigma: "0.5", t: strip ? "14.1347251417" : "0.5", end: 300,
      field: { expression: "z^2", centerRe: strip ? .5 : 0, centerIm: strip ? 14 : 0,
        width: strip ? 4 : 2, height: strip ? 32 : 2, size: 33, mode: "phase", overlays: true } };
  }
  if (id === "RH-S10" || id === "RH-S11") return { ...defaultRHStudy("RH-S07"), id, a: "12", b: "28",
    t: "14.1347251417", end: 300 };
  if (id === "RH-S13") return { ...defaultRHStudy("RH-S07"), id, sigma: "0.4", t: "3", end: 300 };
  if (id === "RH-S14") return { ...defaultRHStudy("RH-S07"), id, a: "10", end: 100 };
  return { version: 1, id, a: "2", b: id === "RH-S02" ? "0" : id === "RH-S05" ? ".01" : "3", sigma: id === "RH-S02" ? "1" : "2",
    t: id === "RH-S02" || id === "RH-S03" ? "3" : "0", branch: 0, start: id === "RH-S03" ? 1 : 0,
    end: 100, selected: id === "RH-S01" ? 2 : 3, display: "linear", phase: "principal",
    view: "guided", sweep: "base", connect: false };
}

export function normalizeRHStudy(value: unknown): RHStudyState | null {
  if (!value || typeof value !== "object") return null;
  const s = value as RHStudyState;
  if (s.version !== 1 || typeof s.id !== "string" || !Object.hasOwn(RH_STUDIES, s.id)) return null;
  const fieldStudy = s.id === "RH-S08" || s.id === "RH-S09";
  const f = s.field;
  if (fieldStudy && (!f || Object.keys(f).length !== 8 + Number(f.adaptive !== undefined) +
      Number(f.candidates !== undefined) + Number(f.slice !== undefined) + Number(f.phaseContour !== undefined) +
      Number(f.refinementThreshold !== undefined) + Number(f.refinementDepth !== undefined) + Number(f.clipHeight !== undefined) ||
      (f.refinementDepth !== undefined && ![1,2].includes(f.refinementDepth)) ||
      (f.clipHeight !== undefined && ![.5,2,10,50].includes(f.clipHeight)) ||
      (f.refinementThreshold !== undefined && ![.25,.5,1,2].includes(f.refinementThreshold)) ||
      (f.phaseContour !== undefined && ![-135,-90,-45,0,45,90,135,180].includes(f.phaseContour)) ||
      (f.slice !== undefined && f.slice !== "horizontal" && f.slice !== "vertical") ||
      (f.adaptive !== undefined && typeof f.adaptive !== "boolean") ||
      (f.candidates !== undefined && (s.id !== "RH-S09" || typeof f.candidates !== "boolean")) || typeof f.expression !== "string" ||
      f.expression.length === 0 || f.expression.length > 256 || ![f.centerRe, f.centerIm, f.width, f.height].every(Number.isFinite) ||
      Math.abs(f.centerRe) > 400 || Math.abs(f.centerIm) > 400 || f.width <= 1e-8 || f.width > 400 ||
      f.height <= 1e-8 || f.height > 400 || ![33, 65, 129].includes(f.size) ||
      !["phase", "re", "im", "modulus", "log-modulus"].includes(f.mode) || typeof f.overlays !== "boolean")) return null;
  const layout = s.workspaceLayout;
  if (layout !== undefined && (!layout || Object.keys(layout).length !== 4 ||
      ![1, 2, 4].includes(layout.count) || ![0, 1, 2, 3].includes(layout.primary) ||
      !Number.isFinite(layout.left) || layout.left < 160 || layout.left > 340 ||
      !Number.isFinite(layout.right) || layout.right < 220 || layout.right > 420)) return null;
  const supportsSurface = fieldStudy || ["RH-S01", "RH-S02", "RH-S03", "RH-S04"].includes(s.id);
  if ((!fieldStudy && f !== undefined) ||
      (s.surfaceVisible !== undefined && (typeof s.surfaceVisible !== "boolean" ||
        !supportsSurface)) ||
      (s.surfaceCamera !== undefined && (!supportsSurface || !validRHSurfaceCamera(s.surfaceCamera))) ||
      (s.contour !== undefined && (!fieldStudy || !validRHContour(s.contour))) ||
      (s.candidateSource !== undefined && (s.id !== "RH-S09" || !validRHCandidateSource(s.candidateSource))) ||
      (s.comparisonCatalogue !== undefined && (!s.candidateSource || !validRHCandidateSource(s.comparisonCatalogue))) ||
      (s.gramIndex !== undefined && (s.id !== "RH-S10" || !Number.isInteger(s.gramIndex) || s.gramIndex < -1 || s.gramIndex > 70)) ||
      (s.zeroPairs !== undefined && (s.id !== "RH-S14" || !Number.isInteger(s.zeroPairs) || s.zeroPairs < 0 || s.zeroPairs > 6)) ||
      (s.precisionProbe !== undefined && (!["RH-S07", "RH-S09"].includes(s.id) || !validRHPrecisionProbe(s.precisionProbe))) ||
      (s.precisionGrid !== undefined && (s.id !== "RH-S09" || !validRHPrecisionGrid(s.precisionGrid))) ||
      (s.comparisonPrecisionGrid !== undefined && (s.id !== "RH-S09" || !validRHPrecisionGrid(s.comparisonPrecisionGrid))) ||
      (s.precisionCamera !== undefined && (s.id !== "RH-S09" || !validRHSurfaceCamera(s.precisionCamera))) ||
      (s.precisionDigits !== undefined && (!["RH-S07", "RH-S09"].includes(s.id) || ![24,50,80,120].includes(s.precisionDigits))) ||
      (s.research !== undefined && !validRHResearchSettings(s.research)) ||
      (s.familyParameters !== undefined && !validRHFamily(s.id, s.familyParameters)) ||
      Object.keys(s).length !== Object.keys(defaultRHStudy(s.id)).length +
        Number(s.familyParameters !== undefined) + Number(s.surfaceVisible !== undefined) +
        Number(s.workspaceLayout !== undefined) + Number(s.surfaceCamera !== undefined) + Number(s.contour !== undefined) + Number(s.candidateSource !== undefined) +
        Number(s.precisionProbe !== undefined) + Number(s.comparisonCatalogue !== undefined) +
        Number(s.gramIndex !== undefined) + Number(s.zeroPairs !== undefined) + Number(s.precisionGrid !== undefined) +
        Number(s.precisionDigits !== undefined) + Number(s.research !== undefined) +
        Number(s.comparisonPrecisionGrid !== undefined) + Number(s.precisionCamera !== undefined) ||
      ![s.a, s.b, s.sigma, s.t].every(v => typeof v === "string" && rhExactReal(v) !== null) ||
      ![s.branch, s.start, s.end, s.selected].every(Number.isSafeInteger) ||
      Math.abs(s.branch) > 1000 || s.start < 0 || s.end < s.start || s.end > RH_MAX_TERMS ||
      s.selected < 0 || s.selected > RH_MAX_TERMS ||
      (s.display !== "linear" && s.display !== "log") || (s.phase !== "principal" && s.phase !== "unwrapped") ||
      (s.view !== "guided" && s.view !== "full" && s.view !== "native") ||
      (s.sweep !== "base" && s.sweep !== "exponent" && !(s.id === "RH-S02" && s.sweep === "cut")) ||
      typeof s.connect !== "boolean") return null;
  return s;
}

export type RHStudyRow = Readonly<{
  key: number;
  x: number;
  sample: RHSample;
  term?: RHSample | null;
  cancellation?: number | null;
  comparison?: RHSample;
  bound?: number | null;
  theta?: number | null;
  leakage?: number | null;
  prime?: RHPrimeEvent;
  primeIndex?: number;
  primePi?: number;
  primeTheta?: number;
  baseCoordinate?: Complex;
}>;
export type RHStudyResult = Readonly<{
  rows: readonly RHStudyRow[];
  probe: RHStudyRow | null;
  predecessor: RHStudyRow | null;
  revision: string;
  method: string;
  binaryBits: 53;
  status: string;
  details: Readonly<Record<string, string | number | boolean | null>>;
  field?: RHDomainGrid;
  candidates?: readonly RHRootCandidate[];
  zeroEnclosures?: readonly RHZeroEnclosure[];
  unresolved?: readonly RHRootCandidate[];
  family?: readonly { exponent: string; values: readonly (number | null)[] }[];
  dirichletFamily?: readonly { sigma: string; magnitudes: readonly (number | null)[] }[];
}>;

const valueOf = (literal: string) => rhExactReal(literal)!.value;
const realPowerRow = (x: number, sample: RHSample): RHStudyRow => ({ key: x, x, sample });

export function rhStudyRevision(s: RHStudyState) {
  const field = s.field ? { expression: s.field.expression, centerRe: s.field.centerRe, centerIm: s.field.centerIm,
    width: s.field.width, height: s.field.height, size: s.field.size,
    ...(s.field.adaptive ? { adaptive: true, ...(s.field.refinementThreshold && s.field.refinementThreshold !== 1
      ? { refinementThreshold: s.field.refinementThreshold } : {}), ...(s.field.refinementDepth === 2 ? {refinementDepth:2} : {}) } : {}),
    ...(s.field.candidates ? { candidates: true } : {}),
    ...(s.field.slice === "vertical" ? { slice: "vertical" } : {}) } : null;
  return structuralHash({ id: s.id, method: RH_STUDIES[s.id].method, a: s.a, b: s.b,
    sigma: s.sigma, t: s.t, branch: s.branch, start: s.start, end: s.end, sweep: s.sweep,
    positiveAxis: s.id === "RH-S01" && s.display === "log", ...(field ? { field } : {}),
    ...(s.sweep === "cut" ? { continueSheet: s.connect } : {}),
    ...(s.familyParameters ? { familyParameters: s.familyParameters } : {}) });
}

export function evaluateRHStudy(s: RHStudyState): RHStudyResult {
  if (!normalizeRHStudy(s)) throw Error("Invalid RH study request.");
  const a = valueOf(s.a), b = valueOf(s.b), z = C(valueOf(s.sigma), valueOf(s.t));
  const finish = (rows: readonly RHStudyRow[], probe: RHStudyRow | null = rows.find(row => row.key === s.selected) ?? null,
    predecessor: RHStudyRow | null = null, details: RHStudyResult["details"] = {}, status = "ok"): RHStudyResult =>
    ({ rows, probe, predecessor, details, status, revision: rhStudyRevision(s), method: RH_STUDIES[s.id].method,
      binaryBits: RH_BINARY_BITS });
  if (s.id === "RH-S01") {
    const power = rhRealPower(a, s.b);
    const byBase = s.sweep === "base";
    const x = byBase ? a : b;
    const grid = Array.from({ length: 81 }, (_, i) =>
      byBase && s.display === "log" ? 10 ** ((i - 40) / 20) : (i - 40) / 10);
    if (!grid.includes(x)) grid.push(x);
    grid.sort((left, right) => left - right);
    const rows = grid.map(x => realPowerRow(x, byBase ? rhRealPower(x, s.b).sample :
      a < 0 && x !== b ? rhUnavailable("domain", "Continuous exponent sweep requires a nonnegative base.") :
        rhRealPower(a, x === b ? s.b : String(x)).sample));
    const result = finish(rows, realPowerRow(x, power.sample), null, { logBase: power.logBase,
      baseDerivative: power.baseDerivative, exponentDerivative: power.exponentDerivative });
    if (!byBase) return result;
    return { ...result, family: (s.familyParameters ?? realPowerFamily).map(exponent => ({
      exponent, values: rows.map(row => {
        const value = rhRealPower(row.x, exponent).sample;
        return value.status === "ok" ? value.value.re : null;
      }),
    })) };
  }
  if (s.id === "RH-S02") {
    const base = C(a, b);
    const sample = rhComplexPower(base, z, s.branch);
    if (s.sweep === "cut") {
      const radius = Math.hypot(a, b);
      if (radius === 0 || !Number.isFinite(radius))
        return finish([{ key: 40, x: 0, sample }], { key: 40, x: 0, sample }, null, { "Branch path": "Use a finite nonzero base." });
      const direction = b === 0 && a < 0 ? Math.PI : Math.atan2(b, a);
      let previousArg = direction - 4;
      const rows = Array.from({ length: 81 }, (_, i) => {
        const offset = (i - 40) / 10;
        const angle = direction + offset;
        const point = i === 40 ? base : C(radius * Math.cos(angle), radius * Math.sin(angle));
        const arg = point.im === 0 && point.re < 0 ? Math.PI : Math.atan2(point.im, point.re);
        const crossed = i > 0 && Math.abs(arg - previousArg) > Math.PI;
        previousArg = arg;
        const cut = crossed && !s.connect && !(z.im === 0 && Number.isSafeInteger(z.re));
        return { key: i, x: offset, baseCoordinate: point, sample: cut ?
          rhUnavailable("branch_cut", "A principal-cut crossing splits the displayed path.") :
          rhComplexPower(point, z, s.branch, "logarithm-sheet", s.connect ? angle : undefined) };
      });
      return finish(rows, { key: 40, x: 0, sample }, null,
        { branch: s.branch, "Cut crossing": s.connect ? "Tracked continuous argument" : "Masked principal crossing" });
    }
    const rows = Array.from({ length: 81 }, (_, i) => {
      const offset = (i - 40) / 10;
      const w = s.sweep === "base" ? C(z.re, z.im + offset) : C(z.re + offset, z.im);
      return { key: i, x: offset, sample: rhComplexPower(base, w, s.branch) };
    });
    return finish(rows, { key: 40, x: 0, sample }, null,
      { branch: s.branch, onCut: a < 0 && b === 0, cut: "negative real axis" });
  }
  if (s.id === "RH-S03") {
    const start = Math.max(1, s.start);
    const rows = Array.from({ length: Math.max(0, s.end - start + 1) }, (_, i) => {
      const n = start + i;
      return { key: n, x: n, sample: rhDirichletTerm(n, z) };
    });
    const result = finish(rows);
    if (!s.familyParameters) return result;
    return { ...result, dirichletFamily: s.familyParameters.map(sigma => {
      const parameter = C(valueOf(sigma), z.im);
      return { sigma, magnitudes: rows.map(row => {
        const value = rhDirichletTerm(row.key, parameter);
        return value.status === "ok" ? value.modulus : null;
      }) };
    }) };
  }
  if (s.id === "RH-S07") {
    const zeta = rhZeta(z, { budget: s.end });
    const rows = Array.from({ length: 81 }, (_, i) => {
      const offset = (i - 40) / 10;
      const point = s.sweep === "base" ? C(z.re, z.im + offset) : C(z.re + offset, z.im);
      return { key: i, x: offset, sample: i === 40 ? zeta.sample : rhZeta(point, { budget: s.end }).sample };
    });
    return finish(rows, rows[40], null, { "Analytic truncation bound (binary64)": zeta.truncationBound,
      "Explicit series terms": zeta.terms, "Numerical enclosure": zeta.numericEnclosure,
      "Difference from eta quotient": rhDiscrepancy(zeta.sample, rhEta(z).quotient) }, zeta.sample.status);
  }
  if (s.field) {
    const f = s.field;
    const region = { minRe: f.centerRe - f.width / 2, maxRe: f.centerRe + f.width / 2,
      minIm: f.centerIm - f.height / 2, maxIm: f.centerIm + f.height / 2, size: f.size };
    const strip = s.id === "RH-S09";
    const field = rhDomainGrid(strip ? "ζ" : f.expression, region, s.end, undefined, f.adaptive, f.refinementThreshold, f.refinementDepth);
    const evaluate = strip ? (point: typeof z) => rhZeta(point, { budget: s.end }).sample : compileRHDomain(f.expression);
    const vertical = f.slice === "vertical";
    const selected = vertical ? z.im : z.re;
    const axis = Array.from({ length: f.size }, (_, i) => vertical ? field.cells[i * f.size].coordinate.im : field.cells[i].coordinate.re);
    const xs = [...new Set([...axis, selected])].sort((a, b) => a - b);
    const rows = xs.map(x => ({ key: x, x, sample: evaluate(vertical ? C(z.re, x) : C(x, z.im)) }));
    const probe = rows.find(row => row.key === selected)!;
    const lo = Math.max(-200, region.minIm), hi = Math.min(200, region.maxIm);
    const scan = strip && f.candidates && region.minRe <= .5 && region.maxRe >= .5 && lo < hi
      ? rhScanHardy(lo, hi, 128, s.end) : null;
    return { ...finish(rows, probe, null, { "Grid revision": field.revision, "Valid grid points": field.valid,
      "Masked grid points": field.masked, ...(vertical ? { "Slice real coordinate": z.re } : { "Slice imaginary coordinate": z.im }),
      "Refinement points": field.refined?.length ?? 0, "Flagged cells beyond refinement budget": field.unresolvedRefinements ?? 0,
      "Point classification": strip ? rhZetaPointKind(z) : probe.sample.status,
      ...(f.candidates ? { "Numerical plane markers": scan?.candidates.length ?? 0,
        "Unresolved marker intervals": scan?.unresolved.length ?? null } : {}) }), field,
      ...(scan ? { candidates: scan.candidates, unresolved: scan.unresolved } : {}) };
  }
  if (s.id === "RH-S10" || s.id === "RH-S11") {
    if (!(a < b) || a < -200 || b > 200)
      return finish([], null, null, { "Interval": "Use increasing bounds within [−200, 200]." }, "domain");
    const ordinates = Array.from({ length: 129 }, (_, i) => a + (b - a) * (i / 128));
    const ts = [...new Set([...ordinates, z.im])].sort((a, b) => a - b);
    const rows = ts.map(t => {
      const { hardy, zeta, theta, leakage } = rhHardy(t, s.end);
      return { key: t, x: t, sample: hardy, comparison: zeta, theta, leakage };
    });
    const probe = rows.find(row => row.key === z.im)!;
    if (s.id === "RH-S10") return finish(rows, probe, null,
      { "Continuous θ(t)": probe.theta ?? null, "Imaginary leakage": probe.leakage ?? null });
    const scan = rhScanHardy(a, b, 128, s.end);
    const zeroEnclosures = rhZeroEnclosures(s.a, s.b);
    return { ...finish(rows, probe, null, { "Bracket search intervals": scan.intervals,
      "Same-sign intervals": scan.sameSign, "Unresolved intervals": scan.unresolved.length,
      "Numerical candidates": scan.candidates.length, "Bundled verified enclosures": zeroEnclosures.length,
      "Total zeros in scan interval": "Uncertified" }),
      candidates: scan.candidates, unresolved: scan.unresolved, zeroEnclosures };
  }
  if (s.id === "RH-S12") {
    const product = rhEulerProduct(z, s.end);
    const partial = rhPartialSums(z, s.end);
    const rows = product.rows.filter(row => row.p >= s.start).map(row => ({ key: row.p, x: row.p,
      sample: row.product, term: row.factor, comparison: partial.rows[row.p]?.sum, primeIndex: row.index }));
    const detail = product.rows.find(row => row.p === s.selected && row.p >= s.start);
    return finish(rows, rows.find(row => row.key === s.selected) ?? null, null,
      { "Finite product status": product.product.status, "Requested primes": product.requestedPrimes,
        "Computed prime rows": product.publishedPrimes, "Infinite identity domain": product.infiniteIdentityDomain,
        "Reference difference at cutoff": product.referenceDifference,
        "Direct versus log method": detail ? rhDiscrepancy(detail.product, detail.direct) : null,
        "Sum of principal factor log phases": detail?.summedLog?.im ?? null }, product.product.status);
  }
  if (s.id === "RH-S13") {
    const center = rhSymmetry(z, s.end);
    const rows = Array.from({ length: 81 }, (_, i) => {
      const offset = (i - 40) / 10;
      const point = s.sweep === "base" ? C(z.re, z.im + offset) : C(z.re + offset, z.im);
      const pair = i === 40 ? center : rhSymmetry(point, s.end);
      return { key: i, x: offset, sample: pair.xi.sample, comparison: pair.reflectedXi.sample };
    });
    return finish(rows, rows[40], null, { "Reflected Re": center.reflected.re, "Reflected Im": center.reflected.im,
      "Conjugate Re": center.conjugate.re, "Conjugate Im": center.conjugate.im,
      "ζ reflection absolute residual": center.absolute, "ζ reflection scaled residual": center.scaled,
      "ζ conjugation residual": center.conjugation, "ξ symmetry residual": center.xiResidual,
      "ξ method": center.xi.method, "Reflected ξ method": center.reflectedXi.method,
      "Independent ξ paths": center.independentXiPaths }, center.xi.sample.status);
  }
  if (s.id === "RH-S14") {
    if (a > 10_000) return finish([], null, null, { "Input": "Use x ≤ 10000." }, "domain");
    const selected = rhPrimeFunctions(a), plot = rhPrimeFunctions(s.end);
    const rows: RHStudyRow[] = [{ key: 0, x: 0, sample: rhSample(C()), primePi: 0, primeTheta: 0 },
      ...plot.rows.map(prime => ({ key: prime.at, x: prime.at, sample: rhSample(C(prime.right.psi)), prime,
        primePi: prime.right.pi, primeTheta: prime.right.theta }))];
    if (rows.at(-1)!.x < s.end) rows.push({ key: s.end, x: s.end, sample: rhSample(C(plot.totals.psi)),
      primePi: plot.totals.pi, primeTheta: plot.totals.theta });
    const probe = { key: a, x: a, sample: rhSample(C(selected.totals.psi)), ...(selected.jump ? { prime: selected.jump } : {}) };
    return finish(rows, probe, null, { "π(x)": selected.totals.pi, "θ(x)": selected.totals.theta,
      "ψ(x)": selected.totals.psi, "ψ(x) − x": selected.totals.psi - a, "Jump convention": selected.convention,
      "Prime at jump": selected.jump?.p ?? null, "Power at jump": selected.jump?.exponent ?? null,
      "ψ left limit": selected.jump?.left.psi ?? selected.totals.psi });
  }
  const alternating = s.id === "RH-S06";
  const sums = rhPartialSums(z, s.end, { alternating });
  const ordinary = alternating ? rhPartialSums(z, s.end) : null;
  const rows = sums.rows.map(({ n, sum, term, cancellation }) => ({ key: n, x: n, sample: sum, term, cancellation,
    ...(ordinary?.rows[n] ? { comparison: ordinary.rows[n].sum } : {}),
    ...(s.id === "RH-S05" ? { bound: rhOrdinaryTail(z.re, n).bound } : {}) }));
  const visible = rows.filter(row => row.key >= s.start);
  const probe = visible.find(row => row.key === s.selected) ?? null;
  const details: Record<string, string | number | boolean | null> = {};
  if (s.id === "RH-S05") {
    const planned = rhPlanTail(z.re, b, s.end);
    const tail = rhOrdinaryTail(z.re, probe?.key ?? s.end);
    details["Tail applicability"] = tail.status.toUpperCase();
    details["Absolute truncation bound"] = tail.bound;
    details["Measured ζ difference"] = z.re > 1 && probe ? rhDiscrepancy(probe.sample, rhZeta(z).sample) : null;
    details["Target tolerance"] = b;
    details["Planned N"] = planned.n;
    details["Planning status"] = planned.status.toUpperCase();
  }
  if (alternating) {
    const eta = rhEta(z);
    details["Eta denominator magnitude"] = eta.denominator;
    details["Quotient status"] = eta.quotient.status.toUpperCase();
    details["Euler transform Re eta"] = eta.eta.status === "ok" ? eta.eta.value.re : null;
    details["Euler transform Im eta"] = eta.eta.status === "ok" ? eta.eta.value.im : null;
    details["48 vs 64 Euler levels difference"] = eta.empiricalDifference;
    details["Accuracy"] = "empirical";
    if (probe && probe.key > 0) {
      const odd = probe.key % 2 === 0 ? probe.key - 1 : probe.key;
      const firstTerm = sums.rows[odd]?.term, secondTerm = sums.rows[odd + 1]?.term;
      details["Selected eta pair"] = odd + " and " + (odd + 1);
      details["Pair status"] = firstTerm?.status === "ok" && secondTerm?.status === "ok" ? "computed" : "incomplete";
      details["Pair contribution Re"] = firstTerm?.status === "ok" && secondTerm?.status === "ok"
        ? firstTerm.value.re + secondTerm.value.re : null;
      details["Pair contribution Im"] = firstTerm?.status === "ok" && secondTerm?.status === "ok"
        ? firstTerm.value.im + secondTerm.value.im : null;
    }
  }
  const result = finish(visible, probe, probe ? rows[probe.key - 1] ?? null : null, details, sums.status);
  if (s.id !== "RH-S04" || !s.familyParameters) return result;
  return { ...result, dirichletFamily: s.familyParameters.map(sigma => {
    const familySums = rhPartialSums(C(valueOf(sigma), z.im), s.end);
    return { sigma, magnitudes: visible.map(row => {
      const value = familySums.rows[row.key]?.sum;
      return value?.status === "ok" ? value.modulus : null;
    }) };
  }) };
}

export function rhStudyExpression(s: RHStudyState): string | null {
  const z = "{" + s.sigma + "," + s.t + "}";
  switch (s.id) {
    case "RH-S01": return "M3DRealPower[" + s.a + "," + s.b + "]";
    case "RH-S02": return "M3DComplexPower[{" + s.a + "," + s.b + "}," + z + "," + s.branch + "]";
    case "RH-S03": return s.selected >= Math.max(1, s.start) && s.selected <= s.end
      ? "M3DDirichletTerm[" + s.selected + "," + z + "]" : null;
    case "RH-S04": return s.selected >= s.start && s.selected <= s.end
      ? "M3DDirichletPartialSum[" + s.selected + "," + z + "]" : null;
    case "RH-S05": return s.selected >= s.start && s.selected <= s.end
      ? "M3DDirichletTail[" + s.selected + "," + z + "," + s.b + "," + s.end + "]" : null;
    case "RH-S06": return "M3DDirichletEta[" + z + "," + s.selected + "]";
    case "RH-S07": return "M3DZeta[" + z + "," + s.end + "]";
    case "RH-S08": return "M3DComplexSample[" + JSON.stringify(s.field!.expression) + "," + z + "]";
    case "RH-S09": return "M3DZeta[" + z + "," + s.end + "]";
    case "RH-S10": return "M3DHardyZ[" + s.t + "," + s.end + "]";
    case "RH-S11": return "M3DZetaZeroCandidate[" + s.a + "," + s.b + ",128," + s.end + "]";
    case "RH-S12": return "M3DEulerProduct[" + z + "," + s.end + "," + s.selected + "]";
    case "RH-S13": return "M3DZetaSymmetry[" + z + "," + s.end + "]";
    case "RH-S14": return "M3DPrimeChebyshev[" + s.a + "]";
  }
}

const reportChecksum = (value: unknown) => sha256Checksum(new TextEncoder().encode(canonicalJsonStringify(value)));
export const RH_NATIVE_PROVIDER = Object.freeze({ id: "math3d-native", version: 1, binaryBits: 53,
  arbitraryPrecision: false, verifiedEnclosures: false } as const);

export function createRHStudyReport(state: RHStudyState, result: RHStudyResult, options: {
  buildRevision?: string; elapsedMs?: number;
} = {}) {
  if (result.revision !== rhStudyRevision(state) || result.probe?.key !== evaluateProbeKey(state, result))
    throw Error("The study result is stale.");
  if (!validEnclosureEvidence(state, result)) throw Error("The enclosure evidence differs from the verified catalog.");
  const buildRevision = /^[a-f0-9]{7,64}$/i.test(options.buildRevision ?? "") ? options.buildRevision! : null;
  const elapsedMs = Number.isFinite(options.elapsedMs) && options.elapsedMs! >= 0 ? options.elapsedMs! : null;
  const body = { format: "math3d.rh-study", version: 2, state, result, inputHash: structuralHash(state),
    source: rhStudyExpression(state), evidence: { provider: RH_NATIVE_PROVIDER, buildRevision, elapsedMs,
      method: result.method, requestedBinaryBits: 53, achievedBinaryBits: result.binaryBits,
      verification: "NOT_CERTIFIED", evidenceKind: "numerical_experiment",
      absoluteErrorGoal: state.id === "RH-S05" ? valueOf(state.b) : null,
      errorKind: state.id === "RH-S05" || state.id === "RH-S07" ? "analytic_truncation_only" :
        state.id === "RH-S06" || state.id === "RH-S11" || state.id === "RH-S13" ? "empirical" : "not_estimated",
    },
  } as const;
  return { ...body, checksum: reportChecksum(body) };
}

function evaluateProbeKey(state: RHStudyState, result: RHStudyResult) {
  if (state.id === "RH-S01") return valueOf(state.sweep === "base" ? state.a : state.b);
  if (state.id === "RH-S02" || state.id === "RH-S07" || state.id === "RH-S13") return 40;
  if (state.field) return valueOf(state.field.slice === "vertical" ? state.t : state.sigma);
  if (state.id === "RH-S10" || state.id === "RH-S11") return result.rows.length ? valueOf(state.t) : undefined;
  if (state.id === "RH-S14") return result.rows.length ? valueOf(state.a) : undefined;
  return result.rows.some(row => row.key === state.selected) ? state.selected : undefined;
}

function validEnclosureEvidence(state: RHStudyState, result: RHStudyResult): boolean {
  return result.zeroEnclosures === undefined || state.id === "RH-S11" &&
    structuralHash(result.zeroEnclosures) === structuralHash(rhZeroEnclosures(state.a, state.b));
}

export function readRHStudyReport(value: unknown): RHStudyState | null {
  if (!value || typeof value !== "object") return null;
  try {
    const report = value as Omit<ReturnType<typeof createRHStudyReport>, "version"> & { version: number };
    if (report.format !== "math3d.rh-study" || (report.version !== 1 && report.version !== 2)) return null;
    const state = normalizeRHStudy(report.state);
    if (!state || report.inputHash !== structuralHash(state) || report.source !== rhStudyExpression(state) ||
        report.result?.revision !== rhStudyRevision(state) || report.result.method !== RH_STUDIES[state.id].method) return null;
    if (report.version === 1) {
      const current = evaluateRHStudy(state);
      if (current.zeroEnclosures && report.result.zeroEnclosures === undefined) {
        const { zeroEnclosures: omitted, ...legacy } = current;
        const { "Total zeros in scan interval": total, "Bundled verified enclosures": count, ...details } = legacy.details;
        const previous = { ...legacy, details: { ...details, "Formal zero count": "Unavailable" } };
        return structuralHash(report.result) === structuralHash(previous) ? state : null;
      }
      return structuralHash(report.result) === structuralHash(current) ? state : null;
    }
    if (report.evidence?.verification !== "NOT_CERTIFIED" || report.evidence.method !== report.result.method ||
        report.evidence.achievedBinaryBits !== RH_NATIVE_PROVIDER.binaryBits ||
        report.evidence.requestedBinaryBits !== RH_NATIVE_PROVIDER.binaryBits ||
        structuralHash(report.evidence.provider) !== structuralHash(RH_NATIVE_PROVIDER)) return null;
    if (!validEnclosureEvidence(state, report.result)) return null;
    const { checksum, ...body } = report;
    return checksum === reportChecksum(body) ? state : null;
  } catch {
    return null;
  }
}
