import { replayBooleanStudy, runBooleanStudy, cutterMesh, type Cutter } from "../graph2d/booleanStudy";
import { maxClosedArchiveBytes, parseClosedMesh } from "../graph2d/closedMeshArchive";
import type { MeshInput } from "../../../packages/core/src/closedMesh";
import type { SolidOperation } from "../../../packages/core/src/solidBoolean";
type Request = {
  mesh: MeshInput;
  other?: File;
  cutter: Cutter;
  file?: File;
  locked: boolean;
  operation: SolidOperation;
  budget: number;
};
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const { mesh, other, cutter, file, locked, operation, budget } = data;
    if (((file ?? other)?.size ?? 0) > maxClosedArchiveBytes) throw Error("Oversized input");
    const study = file
      ? replayBooleanStudy(await file.text(), locked ? mesh : undefined)
      : runBooleanStudy(
          mesh,
          other ? parseClosedMesh(await other.text()) : cutterMesh(cutter, mesh),
          operation,
          budget,
        );
    self.postMessage({ study });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
