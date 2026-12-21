import { sectionFrame, type SectionVector } from "./obliqueSection";
import { measurePlane, type SectionSurface } from "./planeStudy";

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

export function sectionProfile(
  mesh: SectionSurface,
  normal: SectionVector,
  slabs: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (![8, 16, 32, 64].includes(slabs) || mesh.indices.length * slabs > 3200000)
    throw Error("Choose 8, 16, 32 or 64 slabs within the triangle budget");
  const support = sectionSupport(mesh, normal);
  const width = (2 * support.extent) / slabs;
  const rows = Array.from({ length: slabs }, (_, i) => {
    const distance = (i + 0.5 - slabs / 2) * width;
    const c = measurePlane(mesh, normal, distance, signal);
    return {
      distance,
      status: c.status,
      paths: c.contours.length,
      holes: c.contours.filter((p) => p.depth !== null && p.depth % 2 === 1)
        .length,
      area: c.area,
      perimeter: c.length,
      contribution: c.area === null ? null : c.area * width,
    };
  });
  return {
    source: mesh.source,
    grid: mesh.side,
    normal: [...normal] as SectionVector,
    slabs,
    width,
    ...support,
    rows,
  };
}
export type SectionProfile = ReturnType<typeof sectionProfile>;
