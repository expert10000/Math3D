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
    self.postMessage({
      report: sectionVolume(sectionSurface(source, side), normal, slabs),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
