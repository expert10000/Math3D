import { evaluateRHStudy, type RHStudyState } from "@math3d/core";

self.onmessage = (event: MessageEvent<RHStudyState>) => {
  try {
    self.postMessage({ result: evaluateRHStudy(event.data) });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
};
