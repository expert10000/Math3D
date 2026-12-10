import { createComplexMapInspector, complexMapSourceKey } from './complexMapInspection';
import { analyzeComplexMapFeatures, algebraicComplexMapFeatures } from './complexMapFeatures';
import { findAlgebraicDiscriminant } from './complexAlgebraic';
import { findComplexCriticalPoints } from './complexMapScience';
import type { ComplexMapSweepSpec } from './complexMapSweep';

/** Numerical diagnostics use mathematical w; display embedding and mesh density are independent. */
export function complexMapAnalysisSource(spec: ComplexMapSweepSpec): ComplexMapSweepSpec {
  return Object.freeze({
    ...spec,
    nu: 2, nv: 2, sweepAxis: 'u', outputMode: 'sweep', wScale: 1, clampAbs: null,
    showIsolines: false, isolinesCountU: 0, isolinesCountV: 0, sheetMode: 'single',
  });
}

export function computeComplexMapAnalysis(source: ComplexMapSweepSpec) {
  const inspector = createComplexMapInspector(source);
  if (inspector.error) throw new TypeError(inspector.error);
  if (![source.uMin, source.uMax, source.vMin, source.vMax].every(Number.isFinite) || source.uMin === source.uMax || source.vMin === source.vMax) throw new TypeError('Complex analysis needs a finite, nondegenerate domain.');
  const algebraic = inspector.algebraic;
  const discriminant = algebraic ? findAlgebraicDiscriminant(algebraic, source) : [];
  return {
    source, algebraic, discriminant,
    critical: findComplexCriticalPoints(source),
    features: source.algebraicEquation ? algebraicComplexMapFeatures(discriminant) : analyzeComplexMapFeatures(source),
  };
}

export type ComplexMapAnalysis = ReturnType<typeof computeComplexMapAnalysis> & { generation: number };
export type ComplexMapAnalysisData = Omit<ReturnType<typeof computeComplexMapAnalysis>, 'algebraic'>;

export function complexMapAnalysisKey(spec: ComplexMapSweepSpec): string {
  // Algebraic root selection also applies to legacy specs with mapMode=standard.
  return JSON.stringify([complexMapSourceKey(spec), spec.algebraicEquation ? spec.sheetIndex : null]);
}

/** Worker results contain data only; compiled evaluators must not cross a structured-clone boundary. */
export function computeComplexMapAnalysisData(source: ComplexMapSweepSpec): ComplexMapAnalysisData {
  const { algebraic: _model, ...data } = computeComplexMapAnalysis(source);
  return data;
}

/** Recompile the small evaluator on the UI thread, without repeating any numerical search. */
export function restoreComplexMapAnalysis(data: ComplexMapAnalysisData, generation: number): ComplexMapAnalysis {
  const source = complexMapAnalysisSource(data.source);
  return { ...data, source, algebraic: source.algebraicEquation ? createComplexMapInspector(source).algebraic : null, generation };
}

/** One current result per workspace, with no global cache or unbounded expression history. */
export class ComplexMapAnalysisCache {
  private key: string | null = null;
  private value: ComplexMapAnalysis | null = null;
  private generation = 0;
  private compute: typeof computeComplexMapAnalysis;

  constructor(compute = computeComplexMapAnalysis) { this.compute = compute; }

  read(spec: ComplexMapSweepSpec | null): ComplexMapAnalysis | null {
    if (!spec) { this.key = null; this.value = null; return null; }
    const key = complexMapAnalysisKey(spec);
    if (this.value && key === this.key) return this.value;
    // Publish the key only after successful computation, so a failure is retryable.
    const computed = this.compute(complexMapAnalysisSource(spec));
    const value = { ...computed, generation: ++this.generation };
    this.key = key;
    this.value = value;
    return value;
  }
}
