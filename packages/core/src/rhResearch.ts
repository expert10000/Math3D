import { C } from "./complexArithmetic";
import { rhExplicitPsi, rhGramPoint } from "./rhAdvanced";
import { rhLogGamma } from "./rhHardy";
import { rhPrimeFunctions, RH_PRIME_LIMIT } from "./rhPrimes";
import { rhZeroEnclosures } from "./rhZeroEvidence";
import { rhExactReal } from "./rhPowers";

export const RH_RESEARCH_EXPERIMENTS = ["Hardy Z and Gram blocks", "Zero spacing and GUE", "Prime counts", "Explicit formula",
  "Arithmetic functions", "Zero catalogue counts", "Critical strip slices", "Dirichlet convergence", "Xi symmetry"] as const;
export const RH_RESEARCH_X_LIMITS = [25,50,100,250,1000,10000] as const;
export const RH_ARITHMETIC_PROFILES = ["Prime counts and li","Chebyshev functions","Von Mangoldt","Möbius and Mertens"] as const;
export type RHResearchSettings = Readonly<{
  kind: typeof RH_RESEARCH_EXPERIMENTS[number]; gram: number; seed: number; catalogue: boolean; last: number; pairs: number;
  smoothing?: boolean; arithmetic?: typeof RH_ARITHMETIC_PROFILES[number]; interval?: readonly [number,number];
}>;
export const RH_DEFAULT_RESEARCH: RHResearchSettings = {
  kind: "Hardy Z and Gram blocks", gram: 10, seed: 73, catalogue: false, last: 100, pairs: 6,
};
export function validRHResearchSettings(settings: RHResearchSettings) {
  return !!settings && Object.keys(settings).length === 6 + Number(settings.smoothing !== undefined) +
    Number(settings.arithmetic !== undefined) + Number(settings.interval !== undefined) &&
    (settings.smoothing === undefined || typeof settings.smoothing === "boolean") &&
    (settings.arithmetic === undefined || RH_ARITHMETIC_PROFILES.includes(settings.arithmetic)) &&
    (settings.interval === undefined || (Array.isArray(settings.interval) && settings.interval.length === 2 &&
      settings.interval.every(t => Number.isFinite(t) && Math.abs(t) <= 100) && settings.interval[0] < settings.interval[1])) &&
    RH_RESEARCH_EXPERIMENTS.includes(settings.kind) &&
    Number.isInteger(settings.gram) && settings.gram >= 0 && settings.gram <= 60 &&
    Number.isInteger(settings.seed) && settings.seed >= 0 && settings.seed <= 4294967295 &&
    typeof settings.catalogue === "boolean" &&
    RH_RESEARCH_X_LIMITS.some(value => value === settings.last) &&
    Number.isInteger(settings.pairs) && settings.pairs >= 0 && settings.pairs <= 6;
}

/** Leading Riemann–Siegel remainder, DLMF 25.10.3–4. */
export function rhRiemannSiegel(t: number) {
  if (!Number.isFinite(t) || t < 10 || t > 400) return null;
  const theta = rhLogGamma(C(.25, t / 2))!.im - t / 2 * Math.log(Math.PI);
  const u = Math.sqrt(t / (2 * Math.PI)), terms = Math.floor(u), p = u - terms;
  let main = 0;
  for (let n = 1; n <= terms; n++) main += 2 * Math.cos(theta - t * Math.log(n)) / Math.sqrt(n);
  // Cancel the common vanishing sine factor near the removable singularities.
  const root = p < .5 ? .25 : .75;
  const d = p - root;
  const sinc = (x: number) => x === 0 ? 1 : Math.sin(x) / x;
  const coefficient = Math.abs(d) < .125
    ? Math.abs((p + root - 1) * sinc(2 * Math.PI * d * (p + root - 1)) / sinc(2 * Math.PI * d))
    : Math.cos(2 * Math.PI * (p * p - p - 1/16)) / Math.cos(2 * Math.PI * p);
  const correction = (terms % 2 ? 1 : -1) * coefficient / Math.sqrt(u);
  return { theta, terms, main, correction, approximation: main + correction };
}

export function rhGramBlock(start: number, intervals: number) {
  if (!Number.isInteger(start) || start < -1 || !Number.isInteger(intervals) || intervals < 1 ||
      intervals > 8 || start + intervals > 70) return [];
  return Array.from({ length: intervals + 1 }, (_, index) => rhGramPoint(start + index))
    .filter((point): point is NonNullable<typeof point> => point !== null);
}

/** Smooth main-term unfolding; input adjacency comes from the chosen catalogue. */
export function rhUnfoldedSpacings(ordinates: readonly number[]) {
  if (ordinates.length < 2 || ordinates.length > 256 || ordinates.some((t, i) =>
    !Number.isFinite(t) || t <= 2 * Math.PI || (i > 0 && t <= ordinates[i - 1]))) return [];
  const main = (t: number) => t / (2 * Math.PI) * (Math.log(t / (2 * Math.PI)) - 1);
  return ordinates.slice(1).map((right, i) => ({ left: ordinates[i], right, gap: main(right) - main(ordinates[i]) }));
}

export const rhGueDensity = (s: number) => s >= 0 ? 32 / Math.PI ** 2 * s ** 2 * Math.exp(-4 * s ** 2 / Math.PI) : 0;

/** Seeded Gaussian Hermitian 2×2 spacing, divided by its analytic mean. */
export function rhGueGaps(seed: number, count: number) {
  if (!Number.isInteger(count) || count < 0 || count > 4096) return [];
  let state = seed >>> 0;
  const uniform = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + .5) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  return Array.from({length: count}, () => Math.hypot(normal(), normal(), normal()) * Math.sqrt(Math.PI / 8));
}

export function rhPrimeResearch(first: number, last: number, pairs: number, smoothing = false) {
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 2 || last <= first || last > RH_PRIME_LIMIT ||
      !Number.isInteger(pairs) || pairs < 0 || pairs > 6) return [];
  const { rows } = rhPrimeFunctions(last);
  let event = 0;
  const stations = [...new Set(Array.from({ length: 97 }, (_, i) => Math.round(first + (last - first) * i / 96)))];
  return stations.map(x => {
    while (event < rows.length && rows[event].at <= x) event++;
    const pi = rows[event - 1]?.right.pi ?? 0;
    const piApproximation = x / Math.log(x);
    const psi = rhExplicitPsi(x, pairs, smoothing)!;
    return { x, pi, piApproximation, piDifference: pi - piApproximation, ...psi,
      psiDifference: psi.approximation - psi.measuredPsi };
  });
}

/** Counts the bundled disjoint interval catalogue relative to T, not all strip zeros. */
export function rhCatalogueCount(t: number) {
  if (!Number.isFinite(t) || t < 0 || t > 100) return null;
  const rows = rhZeroEnclosures("0","100");
  const ordinate = rhExactReal(String(t));
  if (!ordinate) return null;
  const below = (literal:string) => {
    const edge = rhExactReal(literal)!;
    return edge.numerator * ordinate.denominator < ordinate.numerator * edge.denominator;
  };
  const complete = rows.filter(row => below(row.upper)).length;
  const possible = rows.filter(row => below(row.lower)).length;
  const u = t / (2 * Math.PI);
  return { complete, possible, smooth: t > 0 ? u * (Math.log(u) - 1) + 7/8 : null };
}
