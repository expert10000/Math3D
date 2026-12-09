import { bench, describe } from 'vitest';
import { ComplexMapAnalysisCache, computeComplexMapAnalysis } from './complexMapAnalysis';
import { analyzeComplexMapFeatures } from './complexMapFeatures';
import { createComplexMapInspector } from './complexMapInspection';
import { findAlgebraicDiscriminant } from './complexAlgebraic';
import { findComplexCriticalPoints } from './complexMapScience';
import type { ComplexMapSweepSpec } from './complexMapSweep';

const spec: ComplexMapSweepSpec = {
  inputMode: 'fz', fExpr: 'z', reExpr: 'u', imExpr: 'v', algebraicEquation: 'w^6-w-z=0',
  uMin: -2, uMax: 2, vMin: -2, vMax: 2, nu: 25, nv: 25, sweepAxis: 'u', outputMode: 'sweep',
  wScale: 1, clampAbs: null, showIsolines: false, isolinesCountU: 7, isolinesCountV: 7,
  mapMode: 'riemann', sheetCount: 6, sheetMode: 'all', sheetIndex: 0, branchCutAngle: 0,
};
const cache = new ComplexMapAnalysisCache();
cache.read(spec);
let scale = 1;

describe('Complex map degree-six source analysis', () => {
  bench('independent overlay and workbench searches (previous behavior)', () => {
    analyzeComplexMapFeatures(spec);
    findAlgebraicDiscriminant(createComplexMapInspector(spec).algebraic!, spec);
    findComplexCriticalPoints(spec);
  });
  bench('one shared cold analysis', () => { computeComplexMapAnalysis(spec); });
  bench('display edit reusing the current mathematical source', () => {
    scale = scale === 1 ? 2 : 1;
    cache.read({ ...spec, wScale: scale });
  });
});
