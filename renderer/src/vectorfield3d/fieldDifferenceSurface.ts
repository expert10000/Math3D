import { comparisonSamplers, extractVectorField3DSpeedIsosurface, planVectorField3DIsosurface,
  vectorField3DComparisonTransferKey, vectorField3DIsosurfaceSampler, type VectorField3DDocument,
  type VectorField3DComparisonTransfers, type VectorField3DClipBounds } from "@math3d/core";

export type DifferenceSurfaceInput = { a: VectorField3DDocument; b: VectorField3DDocument;
  clip: VectorField3DClipBounds; level: number; transfers: VectorField3DComparisonTransfers; budget: number };

export function extractDifferenceSurface({ a, b, clip, level, transfers, budget }: DifferenceSurfaceInput) {
  const bundle = a.source.field.kind === "scientific-bundle";
  const pair = comparisonSamplers(a, b, { frame: "cartesian-identical", units: "identical",
    grid: [16, 16, 16], interpolation: bundle ? "verified-volume-trilinear" : "analytic-direct",
    coverage: "complete-or-withhold" }, transfers);
  const sampleA = pair.samplerA?.sample ?? vectorField3DIsosurfaceSampler(a);
  const sampleB = pair.samplerB?.sample ?? vectorField3DIsosurfaceSampler(b);
  const plan = planVectorField3DIsosurface(a, clip, 8000, transfers.a?.volumes[0].sampleShape);
  const [xs, ys, zs] = plan.coordinates;
  const values = new Float64Array(xs.length * ys.length * zs.length);
  let i = 0, min = Infinity, max = -Infinity;
  for (const x of xs) for (const y of ys) for (const z of zs) {
    const point = [x, y, z] as const, left = sampleA(point), right = sampleB(point);
    if (!left || !right) throw new RangeError("Difference surface has incomplete coverage.");
    const delta = Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2]);
    if (!Number.isFinite(delta)) throw new RangeError("Difference surface contains a nonfinite value.");
    values[i++] = delta; min = Math.min(min, delta); max = Math.max(max, delta);
  }
  const geometry = extractVectorField3DSpeedIsosurface(a, plan, values, level, budget);
  const pins = [a, b].map((d, index) => {
    const transfer = index ? transfers.b : transfers.a;
    return { identity: d.identity, references: d.source.field.kind === "scientific-bundle" ? d.source.field.references : null,
      transfer: transfer ? vectorField3DComparisonTransferKey(transfer) : null };
  });
  return { geometry, provenance: { method: "vector-difference-norm-marching-tetrahedra", sources: pins,
    sampling: bundle ? "verified trilinear on identical source frames" : "analytic-direct",
    coordinates: plan.coordinates, range: [min, max], unit: pair.unit } };
}
