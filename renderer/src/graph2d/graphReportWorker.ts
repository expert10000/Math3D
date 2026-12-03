import { computeGraphReport, parseGraph2DDocument, type GraphReportOperation, type GraphReportSettings } from "@math3d/core";
self.onmessage = event => {
  try {
    const request = event.data as { document: unknown; objectId: string; operation: GraphReportOperation; settings: GraphReportSettings };
    const document = parseGraph2DDocument(JSON.stringify(request.document));
    self.postMessage({ result: computeGraphReport(document, request.objectId, request.operation, request.settings) });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : String(error) }); }
};
