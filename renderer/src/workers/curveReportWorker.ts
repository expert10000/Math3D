/// <reference lib="webworker" />
import { executeCurveReportRequest, type CurveReportRequest, type CurveReportResponse, type CurveReportProgress } from "../curveAnalysis/curveReportExecution";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const send = (value: CurveReportResponse | CurveReportProgress) => scope.postMessage(value);
scope.onmessage = (event: MessageEvent<CurveReportRequest>) => {
  const request = event.data;
  try { send(executeCurveReportRequest(request, send)); }
  catch (error) { send({ type: "error", requestId: request.requestId, operation: request.operation, fingerprint: request.fingerprint,
    message: error instanceof Error ? error.message : String(error) }); }
};
