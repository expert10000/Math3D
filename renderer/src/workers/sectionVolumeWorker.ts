import { sectionSurface } from "../../../packages/core/src/planeStudy";
import { sectionVolume } from "../../../packages/core/src/sectionVolume";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
self.onmessage = ({
  data,
}: {
  data: { source: string; side: number; normal: SectionVector; slabs: number };
}) => {
  try {
    const { source, side, normal, slabs } = data;
    self.postMessage({
      report: sectionVolume(sectionSurface(source, side), normal, slabs),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
