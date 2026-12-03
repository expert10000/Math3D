import { computeGraphReport, parseGraph2DDocument, type GraphReportOperation, type GraphReportSettings, type Graph2DPointRow } from "@math3d/core";
self.onmessage = event => {
  try {
    const request = event.data as { document: unknown; objectId: string; operation: GraphReportOperation; settings: GraphReportSettings; rows?: readonly Graph2DPointRow[] | null };
    const document = parseGraph2DDocument(JSON.stringify(request.document));
    self.postMessage({ result: computeGraphReport(document, request.objectId, request.operation, request.settings, request.rows ?? null) });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : String(error) }); }
};
