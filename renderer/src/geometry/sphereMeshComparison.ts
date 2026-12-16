import { computeMeshDifferentialGeometry } from "../mesh/meshDifferentialGeometry";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshTopologyInspector } from "../mesh/topologyInspector";
import { computeGeometryAnalysisBasicMetrics } from "./analysisBridge";

/** Rigid placement has no effect on these measurements. Working in mesh-local
 * coordinates also avoids losing triangle precision under large translations. */
export function measureSphereDisplayMesh(mesh: SurfaceMeshData) {
  const topology = computeMeshTopologyInspector(mesh, { rowLimit: 0, itemLimit: 0, includeNonManifoldEdgeExamples: false });
  const metrics = computeGeometryAnalysisBasicMetrics(mesh);
  const closed = Boolean(topology?.watertight && topology.manifold && topology.orientationConsistent
    && topology.connectedComponentCount === 1 && topology.isolatedVertexCount === 0 && metrics.volume != null);

  const field = closed ? computeMeshDifferentialGeometry(mesh) : null;
  const estimates: number[] = [];
  field?.K.forEach((value, index) => {
    if (Number.isFinite(value) && field.validMask[index]) estimates.push(value);
  });
  estimates.sort((a, b) => a - b);
  const middle = Math.floor(estimates.length / 2);
  const medianGaussian = estimates.length === 0 ? null
    : estimates.length % 2 ? estimates[middle] : (estimates[middle - 1] + estimates[middle]) / 2;
  return {
    area: metrics.area,
    volume: closed ? metrics.volume : null,
    medianGaussian,
    validCurvatureVertices: estimates.length,
    euler: topology?.eulerCharacteristic ?? null,
    closed,
  };
}

export function sphereDisplayMeshErrors(
  mesh: ReturnType<typeof measureSphereDisplayMesh>,
  radius: number,
  scale: number,
) {
  const radiusSquared = radius ** 2;
  const scaleSquared = scale ** 2;
  const area = 4 * Math.PI * radiusSquared;
  const volume = 4 * Math.PI * radius ** 3 / 3;
  const gaussian = 1 / radiusSquared;
  const values = {
    area: mesh.area * scaleSquared,
    volume: mesh.volume == null ? null : mesh.volume * scale ** 3,
    gaussian: mesh.medianGaussian == null ? null : mesh.medianGaussian / scaleSquared,
  };
  const relative = (value: number | null, reference: number) =>
    value != null && Number.isFinite(value) && Number.isFinite(reference) && reference > 0
      ? Math.abs(value / reference - 1) : null;
  return {
    values,
    area: relative(values.area, area),
    volume: relative(values.volume, volume),
    gaussian: relative(values.gaussian, gaussian),
  };
}
