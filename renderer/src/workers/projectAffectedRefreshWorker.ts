import { parseMath3DProject, serializeMath3DProject } from "@math3d/core";
import { recomputeAffectedProject } from "../projects/projectAffectedRefresh";

self.onmessage = ({ data }: MessageEvent<{ project: string; documentId: string }>) => {
  try {
    const outcome = recomputeAffectedProject(parseMath3DProject(data.project), data.documentId);
    const { project, ...counts } = outcome;
    self.postMessage({ ok: true, project: serializeMath3DProject(project), ...counts });
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : "Project recomputation failed." });
  }
};
