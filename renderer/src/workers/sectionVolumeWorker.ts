import { adaptiveVolume } from "../../../packages/core/src/adaptiveVolume";
import { replayVolume, maxProfileBytes } from "../graph2d/volumeArchive";
import { sectionSurface } from "../../../packages/core/src/planeStudy";
import { sectionVolume } from "../../../packages/core/src/sectionVolume";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
self.onmessage = async ({
  data,
}: {
  data: {
    source: string;
    side: number;
    normal: SectionVector;
    slabs: number;
    refine?: { budget: number; threshold: number };
    file?: File;
    lockedSource?: string;
  };
}) => {
  try {
    if (data.file) {
      if (data.file.size > maxProfileBytes)
        throw Error("Oversized volume profile");
      const restored = replayVolume(await data.file.text(), data.lockedSource);
      self.postMessage({ restored });
      return;
    }
    const { source, side, normal, slabs } = data;
    const mesh = sectionSurface(source, side);
    self.postMessage({
      report: data.refine
        ? adaptiveVolume(
            mesh,
            normal,
            slabs,
            data.refine.budget,
            data.refine.threshold,
          )
        : sectionVolume(mesh, normal, slabs),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
