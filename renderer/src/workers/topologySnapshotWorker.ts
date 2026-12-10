import { executeTopologySnapshotPayload } from "../topology/snapshotAnalysisOperation";

self.onmessage = (event: MessageEvent) => {
  const { jobId, source, payload } = event.data;
  try {
    self.postMessage({ type: "result", jobId, source, output: executeTopologySnapshotPayload(payload) });
  } catch (error) {
    self.postMessage({ type: "error", jobId, source, message: error instanceof Error ? error.message : String(error) });
  }
};
