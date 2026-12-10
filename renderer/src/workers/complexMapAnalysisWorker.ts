/// <reference lib="webworker" />
import { complexMapAnalysisKey, computeComplexMapAnalysisData } from '../math/complexMapAnalysis';
import { COMPLEX_MAP_SOURCE_ANALYSIS_VERSION, type ComplexMapAnalysisRequest, type ComplexMapAnalysisResponse } from './complexMapAnalysisProtocol';

/** Terminating this worker interrupts the numerical searches, including synchronous root solvers. */
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (event: MessageEvent<ComplexMapAnalysisRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'analyze-source') return;
  const identity = { requestId: request.requestId, sourceKey: request.sourceKey, version: COMPLEX_MAP_SOURCE_ANALYSIS_VERSION };
  let response: ComplexMapAnalysisResponse;
  try {
    if (request.version !== identity.version || complexMapAnalysisKey(request.source) !== request.sourceKey) throw new Error('Complex analysis source or method version does not match.');
    response = { ...identity, type: 'source-result', result: computeComplexMapAnalysisData(request.source) };
  } catch (error) {
    response = { ...identity, type: 'source-error', error: error instanceof Error ? error.message : String(error) };
  }
  scope.postMessage(response);
};
