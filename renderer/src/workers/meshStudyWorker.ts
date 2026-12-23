import { replayMeshStudy, runMeshStudy, type Recipe } from "../graph2d/meshStudy";
import { maxClosedArchiveBytes } from "../graph2d/closedMeshArchive";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
self.onmessage = async ({
  data,
}: MessageEvent<{ source: SliceMesh; file?: File; locked: boolean; recipe: Recipe }>) => {
  try {
    const { source, file, locked, recipe } = data;
    if (file && file.size > maxClosedArchiveBytes) throw Error("Oversized mesh study");
    const study = file
      ? replayMeshStudy(await file.text(), locked ? source : undefined)
      : runMeshStudy(source, recipe);
    self.postMessage({ study });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
