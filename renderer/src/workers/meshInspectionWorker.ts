import { runMeshStudy, type MeshStudyRequest } from "../studies/meshStudyModel";

self.onmessage = ({ data }: MessageEvent<MeshStudyRequest>) => {
  try { self.postMessage({ result: runMeshStudy(data, progress => self.postMessage({ progress })) }); }
  catch (e) { self.postMessage({ error: (e as Error).message }); }
};
