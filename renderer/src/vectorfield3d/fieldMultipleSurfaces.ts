import { extractVectorField3DSpeedIsosurface, planVectorField3DIsosurface,
  vectorField3DIsosurfaceSampler, verifiedVectorFieldSampler, type VectorField3DClipBounds, type VectorField3DDocument,
  type VerifiedVectorFieldTransfer } from "@math3d/core";

export type FieldMultipleSurfacesInput = { document: VectorField3DDocument; clip: VectorField3DClipBounds;
  levels: readonly number[]; budget: number; transfer?: VerifiedVectorFieldTransfer };

export function extractFieldMultipleSurfaces({ document, clip, levels, budget, transfer }: FieldMultipleSurfacesInput) {
  if (!levels.length || levels.length > 4 || levels.some((level, i) =>
    !Number.isFinite(level) || level < 0 || i > 0 && level <= levels[i - 1]!))
    throw new RangeError("Choose up to four increasing nonnegative levels.");
  if (document.source.field.kind === "scientific-bundle" && !transfer)
    throw new TypeError("Verify the scientific components before extracting surfaces.");
  const sampler = transfer ? verifiedVectorFieldSampler(document, transfer).sample :
    vectorField3DIsosurfaceSampler(document);
  const plan = planVectorField3DIsosurface(document, clip, 32_000, transfer?.volumes[0].sampleShape);
  const [xs, ys, zs] = plan.coordinates;
  const speeds = new Float64Array(xs.length * ys.length * zs.length);
  let write = 0;
  for (const x of xs) for (const y of ys) for (const z of zs) {
    const vector = sampler([x, y, z]);
    if (!vector || !vector.every(Number.isFinite)) throw new RangeError("Undefined sample in isosurface domain.");
    speeds[write++] = Math.hypot(...vector);
  }
  return levels.map(level =>
    extractVectorField3DSpeedIsosurface(document, plan, speeds, level, Math.floor(budget / levels.length)));
}
