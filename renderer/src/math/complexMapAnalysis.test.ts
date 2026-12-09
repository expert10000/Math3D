import { describe, expect, it } from 'vitest';
import { ComplexMapAnalysisCache, computeComplexMapAnalysis } from './complexMapAnalysis';
import { analyzeComplexMapFeatures, buildComplexMapFeatureGeometry } from './complexMapFeatures';
import { analyzeContour, computeComplexSeries, DEFAULT_CONTOUR, DEFAULT_SERIES, mapFunction } from './complexMapScience';
import { DEFAULT_COMPLEX_MAP_PRESENTATION } from './complexMapPresentation';
import type { ComplexMapSweepSpec } from './complexMapSweep';

const spec: ComplexMapSweepSpec = {
  inputMode: 'fz', fExpr: 'z^2', reExpr: 'u', imExpr: 'v',
  uMin: -2, uMax: 2, vMin: -2, vMax: 2, nu: 25, nv: 25,
  sweepAxis: 'u', outputMode: 'sweep', wScale: 1, clampAbs: null,
  showIsolines: false, isolinesCountU: 7, isolinesCountV: 7,
  mapMode: 'standard', sheetCount: 2, sheetMode: 'all', sheetIndex: 0, branchCutAngle: 0,
};

describe('Complex map mathematical analysis lifetime', () => {
  it('reuses numerical searches across all display-only changes, while rebuilding feature embeddings', () => {
    let searches = 0;
    const cache = new ComplexMapAnalysisCache(source => { searches++; return computeComplexMapAnalysis(source); });
    const base = { ...spec, fExpr: 'z^2-1' };
    const first = cache.read(base)!;
    for (const patch of [
      { wScale: 3 }, { clampAbs: .2 }, { outputMode: 'both' as const }, { sweepAxis: 'v' as const },
      { nu: 100, nv: 101 }, { showIsolines: true, isolinesCountU: 12, isolinesCountV: 10 }, { sheetMode: 'single' as const },
    ]) expect(cache.read({ ...spec, fExpr: 'z^2-1', ...patch })).toBe(first);
    expect(searches).toBe(1);
    expect(first.critical[0].w.re).toBeCloseTo(-1, 6);
    const before = buildComplexMapFeatureGeometry(base, first.features, DEFAULT_COMPLEX_MAP_PRESENTATION);
    const after = buildComplexMapFeatureGeometry({ ...base, outputMode: 'both', wScale: 3 }, first.features, DEFAULT_COMPLEX_MAP_PRESENTATION);
    expect(after.pointSets[0].points.length).toBe(before.pointSets[0].points.length * 2);
    // The cached source is a neutral embedding, never a stale displayed/scaled value.
    expect(first.source.wScale).toBe(1);
    expect(first.source.clampAbs).toBeNull();
    expect(first.source.outputMode).toBe('sweep');
  });

  it('invalidates on function, domain, input model and active branch changes', () => {
    const cache = new ComplexMapAnalysisCache();
    const first = cache.read(spec)!;
    const shifted = cache.read({ ...spec, fExpr: '(z-1)^2' })!;
    expect(shifted.generation).toBeGreaterThan(first.generation);
    expect(shifted.critical.some(p => Math.abs(p.z.re - 1) < 1e-6)).toBe(true);
    const outside = cache.read({ ...spec, uMin: .2 })!;
    expect(outside.critical).toEqual([]);
    expect(cache.read({ ...spec, inputMode: 'reim', reExpr: 'u*u-v*v', imExpr: '2*u*v' })).not.toBe(outside);
    const rooted = { ...spec, mapMode: 'riemann' as const, fExpr: 'z', sheetCount: 3 };
    const root = cache.read(rooted)!;
    for (const patch of [{ sheetCount: 2 }, { sheetIndex: 1 }, { branchCutAngle: 1 }]) {
      expect(cache.read({ ...rooted, ...patch })).not.toBe(root);
    }
  });

  it('shares algebraic collision results with overlays and matches independent calculations', () => {
    const cache = new ComplexMapAnalysisCache();
    const source = { ...spec, mapMode: 'riemann' as const, algebraicEquation: 'w^3-w-z=0', sheetCount: 3 };
    const result = cache.read(source)!;
    expect(result.discriminant).toHaveLength(2);
    expect(result.features).toEqual(analyzeComplexMapFeatures(source));
    result.features.points.forEach((point, i) => expect(point.z).toBe(result.discriminant[i].z));
    expect(cache.read({ ...source, wScale: 4 })).toBe(result);
    const next = cache.read({ ...source, algebraicEquation: 'w^2-z=0' })!;
    expect(next.discriminant).toHaveLength(1);
    expect(next.discriminant[0].z.re).toBeCloseTo(0, 5);
    expect(next.features.points).toHaveLength(1);
  });

  it('keeps contour and series mathematics invariant under display changes', () => {
    const changed = { ...spec, fExpr: 'exp(z)', wScale: 1e9, clampAbs: .1, outputMode: 'both' as const };
    const source = new ComplexMapAnalysisCache().read(changed)!.source;
    const series = computeComplexSeries(source, DEFAULT_SERIES);
    expect(series.coefficients).toEqual(computeComplexSeries(changed, DEFAULT_SERIES).coefficients);
    expect(series.coefficients[2].value.re).toBeCloseTo(.5, 8);
    expect(analyzeContour(source, DEFAULT_CONTOUR)).toEqual(analyzeContour(changed, DEFAULT_CONTOUR));
  });

  it('invalidates the active algebraic root even in legacy standard-map specifications', () => {
    const cache = new ComplexMapAnalysisCache();
    const legacy = { ...spec, algebraicEquation: 'w^2-z=0' };
    const first = cache.read(legacy)!;
    const second = cache.read({ ...legacy, sheetIndex: 1 })!;
    expect(second).not.toBe(first);
    const a = mapFunction(first.source)({ re: 1, im: 0 })!;
    const b = mapFunction(second.source)({ re: 1, im: 0 })!;
    expect(Math.abs(a.re - b.re)).toBeCloseTo(2, 6);
    expect(a.re + b.re).toBeCloseTo(0, 6);
  });

  it('retains only the current source, clears on removal and retries failed computations', () => {
    let calls = 0;
    const cache = new ComplexMapAnalysisCache(source => {
      if (++calls === 1) throw new Error('interrupted');
      return computeComplexMapAnalysis(source);
    });
    expect(() => cache.read(spec)).toThrow('interrupted');
    const first = cache.read(spec)!;
    expect(cache.read(spec)).toBe(first);
    cache.read({ ...spec, fExpr: 'z^3' });
    expect(cache.read(spec)).not.toBe(first);
    const current = cache.read(spec);
    expect(cache.read(null)).toBeNull();
    expect(cache.read(spec)).not.toBe(current);
    expect(calls).toBe(5);
  });
});
