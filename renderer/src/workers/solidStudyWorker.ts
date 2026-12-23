import { checkSolid } from "../../../packages/core/src/solidValidity";
import { meshInput, type MeshInput } from "../../../packages/core/src/closedMesh";
import { replaySolidStudy } from "../graph2d/solidStudy";
import { maxClosedArchiveBytes } from "../graph2d/closedMeshArchive";
self.onmessage = async ({
  data,
}: MessageEvent<{ file?: File; mesh: MeshInput; budget: number; locked: boolean }>) => {
  try {
    const { mesh, file, budget, locked } = data;
    if (file && file.size > maxClosedArchiveBytes) throw Error("Oversized study");
    const study = file
      ? replaySolidStudy(await file.text(), locked ? mesh : undefined)
      : { mesh: meshInput(mesh), report: checkSolid(mesh, budget), selected: 0 };
    self.postMessage({ study });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
