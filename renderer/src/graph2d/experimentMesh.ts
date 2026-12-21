import { ringTriangleMesh } from "@math3d/core";

import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { Study } from "../kernel/experiment";
// Rotate the z-axis ring into the Graph y-axis convention with determinant +1.
export function meridianMesh(
  data: Extract<Study, { kind: "ring" }>,
): SurfaceMeshData {
  const mesh = ringTriangleMesh(data.R, data.r, data.n);
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1];
    p[i + 1] = p[i + 2];
    p[i + 2] = -y;
  }
  return {
    ...mesh,
    label: "Ring " + data.R + " / " + data.r + " · " + data.n + "²",
    source: { kind: "bakedFromParam" },
  };
}
