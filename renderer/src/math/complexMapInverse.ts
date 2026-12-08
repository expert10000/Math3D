import type { ComplexMapSweepSpec } from "./complexMapSweep";
import { createComplexMapInspector, type ComplexMapLinkedPoint, type MapValue } from "./complexMapInspection";

export type ComplexMapInverseResult = {
  target: MapValue; solutions: ComplexMapLinkedPoint[]; approximation: ComplexMapLinkedPoint | null;
  tolerance: number; evaluations: number; limited: boolean; exhaustive: false;
};

/** Bounded multistart, damped real-Jacobian Newton search, always in mathematical w. */
export function findComplexMapPreimages(spec: ComplexMapSweepSpec, target: MapValue,
  options: { allVisibleSheets?: boolean; maximumEvaluations?: number; maximumSeeds?: number; tolerance?: number } = {}): ComplexMapInverseResult {
  const inspector = createComplexMapInspector(spec);
  let tolerance = options.tolerance ?? 1e-9 * Math.max(1, Math.hypot(target.re, target.im));
  const result: ComplexMapInverseResult = { target, solutions: [], approximation: null, tolerance, evaluations: 0, limited: false, exhaustive: false };
  if (![target.re, target.im].every(Number.isFinite)) return result;
  const u0 = Math.min(spec.uMin, spec.uMax), u1 = Math.max(spec.uMin, spec.uMax);
  const v0 = Math.min(spec.vMin, spec.vMax), v1 = Math.max(spec.vMin, spec.vMax);
  const span = Math.max(u1 - u0, v1 - v0);
  if (!Number.isFinite(span) || span <= 0) return result;
  const budget = options.maximumEvaluations ?? 60_000;
  const maxSeeds = options.maximumSeeds ?? 48;
  const sheets = options.allVisibleSheets !== false && spec.mapMode === "riemann" && spec.sheetMode === "all"
    ? Array.from({ length: inspector.count }, (_, i) => i) : [inspector.activeSheet];
  const residual = (point: ComplexMapLinkedPoint) => Math.hypot(point.value.re - target.re, point.value.im - target.im);
  const evaluate = (u: number, v: number, sheet: number) => {
    if (result.evaluations >= budget) { result.limited = true; return null; }
    result.evaluations++;
    return inspector.evaluate(u, v, sheet, "w");
  };
  const record = (point: ComplexMapLinkedPoint, iterations: number) => {
    const r = residual(point);
    const qualified = { ...point, inverse: { target, residual: r, converged: r <= tolerance, iterations } };
    if (!result.approximation || r < result.approximation.inverse!.residual) result.approximation = qualified;
    if (r <= tolerance && !result.solutions.some(p => p.sheet === point.sheet && Math.hypot(p.u - point.u, p.v - point.v) <= span * 2e-6)) {
      result.solutions.push(qualified);
    }
  };
  for (const sheet of sheets) {
    const seeds: ComplexMapLinkedPoint[] = [];
    for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) {
      const sample = evaluate(u0 + (u1 - u0) * i / 16, v0 + (v1 - v0) * j / 16, sheet);
      if (sample) seeds.push(sample);
    }
    seeds.sort((a, b) => residual(a) - residual(b));
    if (options.tolerance == null && seeds.length) {
      const scales = seeds.map(p => Math.hypot(p.value.re, p.value.im)).sort((a, b) => a - b);
      tolerance = 1e-9 * Math.max(Math.hypot(target.re, target.im), Math.min(1, scales[Math.floor(scales.length / 2)]), Number.MIN_VALUE);
      result.tolerance = tolerance;
    }
    // Include good residual seeds and evenly distributed seeds, so one basin cannot monopolize the search.
    const starts = [...seeds.slice(0, Math.ceil(maxSeeds * .7)), ...seeds.filter((_, i) => i % Math.max(1, Math.floor(seeds.length / Math.max(1, Math.floor(maxSeeds * .3)))) === 0)].slice(0, maxSeeds);
    for (let current of starts) {
      let iterations = 0;
      for (; iterations < 40 && !result.limited; iterations++) {
        const r = residual(current);
        // Continue polishing small residuals near a multiple root, where a small
        // value error alone can still imply a large error in the source point.
        if (r === 0) break;
        const h = Math.max(1e-7, span * 1e-5);
        const ua = Math.max(u0, current.u - h), ub = Math.min(u1, current.u + h);
        const va = Math.max(v0, current.v - h), vb = Math.min(v1, current.v + h);
        const a = evaluate(ua, current.v, sheet), b = evaluate(ub, current.v, sheet);
        const c = evaluate(current.u, va, sheet), d = evaluate(current.u, vb, sheet);
        if (!a || !b || !c || !d || ua === ub || va === vb) break;
        const j00 = (b.value.re - a.value.re) / (ub - ua), j10 = (b.value.im - a.value.im) / (ub - ua);
        const j01 = (d.value.re - c.value.re) / (vb - va), j11 = (d.value.im - c.value.im) / (vb - va);
        const determinant = j00 * j11 - j01 * j10;
        const norm = j00 * j00 + j01 * j01 + j10 * j10 + j11 * j11;
        if (!Number.isFinite(determinant) || Math.abs(determinant) <= Math.max(1e-24, norm * 1e-12)) break;
        const er = current.value.re - target.re, ei = current.value.im - target.im;
        let du = (j11 * er - j01 * ei) / determinant, dv = (-j10 * er + j00 * ei) / determinant;
        const length = Math.hypot(du, dv);
        if (!Number.isFinite(length)) break;
        if (length > span * .5) { du *= span * .5 / length; dv *= span * .5 / length; }
        let improved: ComplexMapLinkedPoint | null = null;
        for (let k = 0; k < 12; k++) {
          const factor = 2 ** -k;
          const next = evaluate(current.u - du * factor, current.v - dv * factor, sheet);
          if (next && residual(next) < r) { improved = next; break; }
        }
        if (!improved) break;
        current = improved;
      }
      record(current, iterations);
      if (result.limited) break;
    }
    if (result.limited) break;
  }
  result.solutions.sort((a, b) => a.sheet - b.sheet || a.u - b.u || a.v - b.v);
  return result;
}
