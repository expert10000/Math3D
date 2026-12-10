import type { ComplexMapAnalysisData } from '../math/complexMapAnalysis';
import type { ComplexMapSweepSpec } from '../math/complexMapSweep';

export const COMPLEX_MAP_SOURCE_ANALYSIS_VERSION = 'complex-map-source-analysis/1' as const;
type Identity = { requestId: number; sourceKey: string; version: typeof COMPLEX_MAP_SOURCE_ANALYSIS_VERSION };
export type ComplexMapAnalysisRequest = Identity & { type: 'analyze-source'; source: ComplexMapSweepSpec };
export type ComplexMapAnalysisResponse = Identity & (
  | { type: 'source-result'; result: ComplexMapAnalysisData }
  | { type: 'source-error'; error: string }
);
