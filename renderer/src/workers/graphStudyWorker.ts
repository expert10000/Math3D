import { runGraphStudy, type GraphSettings } from "../studies/graphStudyModel";

self.onmessage = ({ data }: MessageEvent<GraphSettings>) => {
  try { self.postMessage({ result: runGraphStudy(data) }); }
  catch (e) { self.postMessage({ error: (e as Error).message }); }
};
