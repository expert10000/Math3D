import type { ComplexMapSweepSpec } from "./complexMapSweep";
import { createComplexMapInspector, type ComplexMapLinkedPoint, type MapValue } from "./complexMapInspection";

type InverseCandidate = ComplexMapLinkedPoint & { positionUncertainty?: number };

export type ComplexMapInverseResult = {
  target: MapValue; solutions: InverseCandidate[]; approximation: ComplexMapLinkedPoint | null;
  tolerance: number; evaluations: number; limited: boolean; precisionLimited: boolean; exhaustive: false;
};

const OUTPUT_ROUNDOFF = 4 * Number.EPSILON;
const MAX_RELATIVE_POSITION_UNCERTAINTY = 1e-3;
const componentMagnitude = (value: MapValue) => Math.max(Math.abs(value.re), Math.abs(value.im));

/** Bounded multistart, damped real-Jacobian Newton search, always in mathematical w. */
export function findComplexMapPreimages(spec: ComplexMapSweepSpec, target: MapValue,
  options: { allVisibleSheets?: boolean; maximumEvaluations?: number; maximumSeeds?: number; tolerance?: number } = {}): ComplexMapInverseResult {
  const inspector = createComplexMapInspector(spec);
  const result: ComplexMapInverseResult = {
    target, solutions: [], approximation: null, tolerance: options.tolerance ?? 1e-9,
    evaluations: 0, limited: false, precisionLimited: false, exhaustive: false,
  };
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
  const record = (point: ComplexMapLinkedPoint, iterations: number, converged: boolean, positionUncertainty?: number) => {
    const r = residual(point);
    const candidate: InverseCandidate = { ...point, inverse: { target, residual: r, converged, iterations },
      ...(positionUncertainty === undefined ? {} : { positionUncertainty }) };
    if (!result.approximation || r < result.approximation.inverse!.residual) result.approximation = candidate;
    if (!converged) return;
    const existingIndex = result.solutions.findIndex(p => p.sheet === point.sheet && Math.hypot(p.u - point.u, p.v - point.v)
      <= Math.max(span * 2e-6, (p.positionUncertainty ?? 0) + (positionUncertainty ?? 0)));
    if (existingIndex < 0) {
      result.solutions.push(candidate);
    } else {
      const previous = result.solutions[existingIndex];
      if (r < previous.inverse!.residual) result.solutions[existingIndex] = candidate;
    }
  };
  const jacobian = (point: ComplexMapLinkedPoint, roundoff: number) => {
    const maximumStep = span / 16;
    let h = Math.min(maximumStep, Math.max(1e-7, span * 1e-5));
    while (h > 0) {
      const ua = Math.max(u0, point.u - h), ub = Math.min(u1, point.u + h);
      const va = Math.max(v0, point.v - h), vb = Math.min(v1, point.v + h);
      const a = evaluate(ua, point.v, point.sheet), b = evaluate(ub, point.v, point.sheet);
      const c = evaluate(point.u, va, point.sheet), d = evaluate(point.u, vb, point.sheet);
      if (!a || !b || !c || !d || ua === ub || va === vb) return null;
      const dxRe = b.value.re - a.value.re, dxIm = b.value.im - a.value.im;
      const dyRe = d.value.re - c.value.re, dyIm = d.value.im - c.value.im;
      if (roundoff > 0 && Math.min(Math.hypot(dxRe, dxIm), Math.hypot(dyRe, dyIm)) <= 8 * roundoff) {
        if (h === maximumStep) return null;
        h = Math.min(h * 4, maximumStep);
        continue;
      }
      const dx = ub - ua, dy = vb - va;
      const j00 = dxRe / dx, j10 = dxIm / dx, j01 = dyRe / dy, j11 = dyIm / dy;
      // The determinant test should measure conditioning independently of the size of the map.
      const scale = Math.max(Math.abs(j00), Math.abs(j01), Math.abs(j10), Math.abs(j11));
      if (!(scale > 0) || !Number.isFinite(scale)) return null;
      const m00 = j00 / scale, m01 = j01 / scale, m10 = j10 / scale, m11 = j11 / scale;
      const determinant = m00 * m11 - m01 * m10;
      const norm = Math.hypot(m00, m01, m10, m11);
      if (Math.abs(determinant) <= norm * norm * 1e-12) return null;
      return { m00, m01, m10, m11, scale, determinant, inverseNorm: norm / Math.abs(determinant) };
    }
    return null;
  };
  for (const sheet of sheets) {
    const seeds: ComplexMapLinkedPoint[] = [];
    for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) {
      const sample = evaluate(u0 + (u1 - u0) * i / 16, v0 + (v1 - v0) * j / 16, sheet);
      if (sample) seeds.push(sample);
    }
    if (!seeds.length) continue;
    seeds.sort((a, b) => residual(a) - residual(b));
    const nearest = seeds[0];
    const real = seeds.map(p => p.value.re), imaginary = seeds.map(p => p.value.im);
    const variation = Math.hypot(Math.max(...real) - Math.min(...real), Math.max(...imaginary) - Math.min(...imaginary));
    const outputScale = Math.max(componentMagnitude(target), componentMagnitude(nearest.value));
    const roundoff = OUTPUT_ROUNDOFF * outputScale;
    const reference = Math.max(componentMagnitude(target), Math.min(1, Math.max(...seeds.map(p => componentMagnitude(p.value)))));
    const samplingTolerance = 1e-9 * Math.min(variation, reference);
    const tolerance = options.tolerance ?? Math.max(Number.MIN_VALUE, samplingTolerance, roundoff);
    result.tolerance = tolerance;
    if (variation <= 16 * roundoff) {
      if (!result.limited && residual(nearest) <= tolerance) result.precisionLimited = true;
      record(nearest, 0, false);
      continue;
    }
    const offsetLimited = roundoff > 0 && roundoff >= samplingTolerance;
    // Include good residual seeds and evenly distributed seeds, so one basin cannot monopolize the search.
    const starts = [...seeds.slice(0, Math.ceil(maxSeeds * .7)), ...seeds.filter((_, i) => i % Math.max(1, Math.floor(seeds.length / Math.max(1, Math.floor(maxSeeds * .3)))) === 0)].slice(0, maxSeeds);
    for (let current of starts) {
      let iterations = 0;
      for (; iterations < 40 && !result.limited; iterations++) {
        const r = residual(current);
        // Continue polishing small residuals near a multiple root, where a small
        // value error alone can still imply a large error in the source point.
        if (r === 0) break;
        const slope = jacobian(current, offsetLimited ? roundoff : 0);
        if (!slope) break;
        const { m00, m01, m10, m11, scale, determinant } = slope;
        const er = (current.value.re - target.re) / scale, ei = (current.value.im - target.im) / scale;
        let du = (m11 * er - m01 * ei) / determinant, dv = (-m10 * er + m00 * ei) / determinant;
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
      const r = residual(current);
      let converged = r <= tolerance;
      let positionUncertainty: number | undefined;
      if (converged && offsetLimited) {
        const slope = jacobian(current, roundoff);
        positionUncertainty = slope ? ((r + roundoff) / slope.scale) * slope.inverseNorm : Infinity;
        converged = positionUncertainty <= span * MAX_RELATIVE_POSITION_UNCERTAINTY;
        if (!converged && !result.limited) result.precisionLimited = true;
      }
      record(current, iterations, converged, converged ? positionUncertainty : undefined);
      if (result.limited) break;
    }
    if (result.limited) break;
  }
  result.solutions.sort((a, b) => a.sheet - b.sheet || a.u - b.u || a.v - b.v);
  return result;
}
