import { analyzeVectorField3DRegion, analyzeVectorField3DTheorem, createOrientedRegionSelection,
  type RegionGeometry, type RegionMeasure, type VectorField3DDocument, type VerifiedVectorFieldTransfer } from "@math3d/core";

export type BundleIntegralRequest = {
  document: VectorField3DDocument; geometry: RegionGeometry; measure: RegionMeasure | "divergence" | "stokes";
  resolution: number; transfer: VerifiedVectorFieldTransfer;
};

export function bundleIntegralReport({ document, geometry, measure, resolution, transfer }: BundleIntegralRequest) {
  if (document.source.field.kind !== "scientific-bundle") throw new Error("Choose a verified vector bundle.");
  const selection = createOrientedRegionSelection(document, geometry, "bundle-integral");
  const result = measure === "divergence" || measure === "stokes"
    ? analyzeVectorField3DTheorem(document, selection, measure, resolution, transfer)
    : analyzeVectorField3DRegion(document, selection, measure, resolution, undefined, transfer);
  return { format: "math3d.field-integral-report", version: 1, source: document.identity,
    references: document.source.field.references, fingerprint: transfer.fingerprint, selection, measure, resolution,
    sampling: "trilinear on verified transfer coordinates", transfer: transfer.volumes.map(volume => ({
      component: volume.component, sourceShape: volume.sourceShape, sampleShape: volume.sampleShape,
      resourceSha256: volume.resourceSha256, sampleSha256: volume.sampleSha256 })),
    uncertainty: "Quadrature and refinement estimates describe the transferred interpolant only.", result };
}
