import type { Math3DProject } from "@math3d/core";
import { createNotebookReference } from "@math3d/workbook";
import { replayFieldRegion } from "./fieldRegionWorkbook";
import { exportProjectPackage, type ProjectResourceReader } from "./projectResources";
import { capturePortableProjectResources } from "./scientificProjectPackage";

/** Use the regular Project package so the Workbook, Graph and original source pins reopen together. */
export async function exportFieldRegionReproduction(project: Math3DProject, resultId: string, read: ProjectResourceReader) {
  const reference = createNotebookReference(project, "result", resultId);
  const resources = await capturePortableProjectResources(project, read);
  await replayFieldRegion(project, reference, undefined, item => resources.bytes(item));
  return exportProjectPackage(project, resources);
}
