import { describe, expect, it } from 'vitest';
import { createComplexAnalysisDocument, parseComplexExpressionAst, type ComplexPoint } from '@math3d/core';
import { analyzeComplexExactMvp } from './complexExactAnalysis';
import { contourRecordFromPoints, publishComplexNumericalAnalysis } from './complexNumericalAnalysis';
import { complexContourPath, createComplexContourBudget, integrateComplexPath } from './complexContourAnalysis';

const circle = (count = 64, radius = 1) => Array.from({ length: count + 1 }, (_, i) => ({ re: radius * Math.cos(2 * Math.PI * i / count), im: radius * Math.sin(2 * Math.PI * i / count) }));
const documentFor = (sourceText: string, paths: ComplexPoint[][], closed?: boolean) => createComplexAnalysisDocument({
  function: { sourceText, astVersion: 1, normalizedAst: parseComplexExpressionAst(sourceText, ['z']).ast!, allowedVariables: ['z'] },
  parameters: [], assumptions: [], domain: { re: { min: -3, max: 3 }, im: { min: -3, max: 3 }, exclusions: [] },
  sampling: { strategy: 'adaptive-grid', columns: 64, rows: 64, maximumSamples: 4096, tolerance: 1e-7 },
  contours: paths.map((points, i) => ({ ...contourRecordFromPoints(`path-${i}`, 'polyline', points), ...(closed === undefined ? {} : { closed }) })),
  branchPolicy: { profile: 'principal', cut: { kind: 'principal', angleRadians: Math.PI, points: [] }, includeInfinity: false, sheetCount: 1, activeSheet: 0 }, covering: null, mobius: null,
}, { stableKey: `contour-regression-${sourceText}` });

describe('scientific contour qualification', () => {
  it('integrates an open exponential path without inventing a return edge', () => {
    const document = documentFor('exp(z)', [[{ re: 0, im: 0 }, { re: 1, im: 0 }]]);
    expect(document.contours[0].closed).toBe(false);
    const numerical = publishComplexNumericalAnalysis({ document });
    const contour = numerical.summary.contour as { integral: ComplexPoint; windingAroundOrigin: number | null };
    expect(contour.integral.re).toBeCloseTo(Math.E - 1, 7);
    expect(contour.windingAroundOrigin).toBeNull();
    const exact = analyzeComplexExactMvp({ document }).contour;
    expect((exact.summary.integral as ComplexPoint).re).toBeCloseTo(Math.E - 1, 7);
    expect(exact.summary.zerosMinusPoles).toBeNull();
  });

  it('honors explicit closure independently of the last stored vertex', () => {
    const document = documentFor('z', [[{ re: 0, im: 0 }, { re: 1, im: 0 }, { re: 1, im: 1 }]], true);
    expect(complexContourPath(document.contours[0])).toHaveLength(4);
    const result = analyzeComplexExactMvp({ document }).contour;
    expect((result.summary.integral as ComplexPoint).re).toBeCloseTo(0, 9);
    expect((result.summary.integral as ComplexPoint).im).toBeCloseTo(0, 9);
  });

  it('resolves sparse high-winding images instead of accepting aliased endpoint phases', () => {
    for (const power of [8, 16, 32]) {
      const document = documentFor(`z^${power}`, [circle(8)]);
      expect(analyzeComplexExactMvp({ document }).contour.summary.zerosMinusPoles).toBe(power);
    }
    const clockwise = documentFor('z^8', [circle(8).reverse()]);
    expect(analyzeComplexExactMvp({ document: clockwise }).contour.summary.zerosMinusPoles).toBe(-8);
  });

  it('does not report cuts for entire or rational functions', () => {
    for (const source of ['exp(z)', 'z^2', '1/z', 'sqrt(-1)*z']) {
      const document = documentFor(source, [circle()]);
      const result = publishComplexNumericalAnalysis({ document });
      expect((result.summary.contour as { branchCutCrossings: number }).branchCutCrossings).toBe(0);
      expect(analyzeComplexExactMvp({ document }).contour.status).toBe('numerical');
    }
  });

  it('rejects actual shifted principal cuts and nonholomorphic argument-principle claims', () => {
    for (const source of ['log(z)', 'sqrt(z-1)', '(z-1)^(1/2)']) {
      const document = documentFor(source, [circle(64, 2)]);
      const result = analyzeComplexExactMvp({ document }).contour;
      expect(result.summary.integral, source).toBeNull();
      expect(result.summary.zerosMinusPoles, source).toBeNull();
      expect((publishComplexNumericalAnalysis({ document }).summary.contour as { qualified: boolean }).qualified).toBe(false);
    }
    expect(analyzeComplexExactMvp({ document: documentFor('abs(z)', [circle()]) }).contour.summary.zerosMinusPoles).toBeNull();
  });

  it('never publishes a partial sum when a path passes through a pole', () => {
    const document = documentFor('1/z', [[{ re: -1, im: 0 }, { re: 1, im: 0 }]]);
    const numerical = publishComplexNumericalAnalysis({ document }).summary.contour as { integral: unknown; errorEstimate: unknown };
    expect(numerical.integral).toBeNull();
    expect(numerical.errorEstimate).toBeNull();
    const result = analyzeComplexExactMvp({ document }).contour;
    expect(result.summary.integral).toBeNull();
    expect(result.status).toBe('unsupported');
  });

  it('does not publish the count of only the resolvable contours', () => {
    const document = documentFor('z', [circle(), [{ re: 1, im: 0 }, { re: 2, im: 0 }]]);
    expect(analyzeComplexExactMvp({ document }).contour.summary.zerosMinusPoles).toBeNull();
    expect((publishComplexNumericalAnalysis({ document }).summary.contour as { windingAroundOrigin: unknown }).windingAroundOrigin).toBeNull();
  });

  it('bounds quadrature work and discards an exhausted estimate', () => {
    const budget = { ...createComplexContourBudget(), maximum: 4 };
    const result = integrateComplexPath([{ re: 0, im: 0 }, { re: 1, im: 0 }], z => ({ re: Math.exp(z.re), im: 0 }), 1e-10, budget);
    expect(budget.evaluations).toBe(4);
    expect(budget.limited).toBe(true);
    expect(result.value).toBeNull();
  });

  it('leaves an overflowing aggregate unavailable even when each path integral is finite', () => {
    const path = [{ re: 0, im: 0 }, { re: 10, im: 0 }];
    const document = documentFor('10^307', [path, path]);
    const numerical = publishComplexNumericalAnalysis({ document }).summary.contour as { qualified: boolean; integral: unknown };
    expect(numerical.qualified).toBe(false);
    expect(numerical.integral).toBeNull();
    const result = analyzeComplexExactMvp({ document }).contour;
    expect(result.status).toBe('unsupported');
    expect(result.summary.integral).toBeNull();
  });
});

describe('reviewed exact series centers', () => {
  it('keeps supported zero-centered series and explicitly rejects shifted series for every profile', () => {
    for (const source of ['exp(z)', '1/z', 'sin(z)/z', '1/(z^2+1)']) {
      const document = documentFor(source, []);
      const origin = analyzeComplexExactMvp({ document }).symbolic;
      expect(origin.summary.seriesStatus).toBe('exact');
      for (const expansionPoint of [{ re: 1, im: 0 }, { re: 0, im: 1 }]) {
        const shifted = analyzeComplexExactMvp({ document, expansionPoint }).symbolic;
        expect(shifted.summary.seriesStatus).toBe('unsupported');
        expect(shifted.summary.series).toEqual([]);
        expect(shifted.summary.seriesCenter).toEqual(expansionPoint);
        expect(shifted.summary.derivative).toBe(origin.summary.derivative);
        expect(shifted.status).toBe('exact');
        expect(shifted.resultId).not.toBe(origin.resultId);
        expect(shifted.warnings.join(' ')).toContain('expansion point 0');
      }
    }
  });
});
