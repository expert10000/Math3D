import { executeTopologyPreview } from "../topology/previewOperation";

self.onmessage = (event) => {
  const { jobId, source, payload } = event.data;
  try {
    // Omit optional undefined properties from legacy preview objects at the
    // canonical JSON job boundary; integer matrices already use decimal strings.
    const output = JSON.parse(JSON.stringify(executeTopologyPreview(payload)));
    self.postMessage({ type: "result", jobId, source, output });
  } catch (error) {
    self.postMessage({ type: "error", jobId, source, message: error instanceof Error ? error.message : String(error) });
  }
};
