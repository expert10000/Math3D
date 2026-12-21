import { sectionFrame, type SectionVector } from "./obliqueSection";
import type { SectionSurface } from "./planeStudy";

/** Analytic support along the unit normal for the centered primitive. */
export function sectionSupport(mesh: SectionSurface, normal: SectionVector) {
  const { n } = sectionFrame(normal, 0);
  const { radius, major, tube } = mesh;
  if (radius !== null)
    return {
      direction: n,
      extent: radius,
      reference: (4 * Math.PI * radius ** 3) / 3,
    };
  if (major !== null && tube !== null)
    return {
      direction: n,
      extent: major * Math.hypot(n[0], n[1]) + tube,
      reference: 2 * Math.PI ** 2 * major * tube ** 2,
    };
  throw Error("Volume requires a closed sphere or ring torus");
}
