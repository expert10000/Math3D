import type { VolumeGrid } from "../scene/datasets";
import type { VolumeObject } from "./contracts";
import type { IntegerVolumeLabelMap } from "./segmentation";
import { qualifyVolumeSegmentation } from "./segmentationQualification";
import { volumeGridCellMeasures, volumeGridIndexToWorld, type VolumePoint3 } from "./spatial";

export const MAX_LABEL_BOUNDARY_CELLS = 128 ** 3;
export const MAX_LABEL_BOUNDARY_FACES = 100_000;

// Corner bits encode X, Y, Z offsets from the low corner of one voxel.
const faces = [
  { axis: 0, step: -1, corners: [0, 4, 6, 2] },
  { axis: 0, step: 1, corners: [1, 3, 7, 5] },
  { axis: 1, step: -1, corners: [0, 1, 5, 4] },
  { axis: 1, step: 1, corners: [2, 6, 7, 3] },
  { axis: 2, step: -1, corners: [0, 2, 3, 1] },
  { axis: 2, step: 1, corners: [4, 5, 7, 6] },
] as const;

function visitExposedFaces(
  map: IntegerVolumeLabelMap, label: number, visit: (cell: VolumePoint3, face: typeof faces[number]) => void,
): void {
  const [nx, ny] = map.dimensions;
  const strides = [1, nx, nx * ny];
  for (let index = 0; index < map.data.length; index += 1) {
    if (map.data[index] !== label) continue;
    const cell: VolumePoint3 = [index % nx, Math.floor(index / nx) % ny, Math.floor(index / strides[2])];
    for (const face of faces) {
      const { axis, step } = face;
      const neighbor = cell[axis] + step;
      if (neighbor < 0 || neighbor >= map.dimensions[axis] || map.data[index + step * strides[axis]] !== label) {
        visit(cell, face);
      }
    }
  }
}

function twiceTriangleArea(a: VolumePoint3, b: VolumePoint3, c: VolumePoint3): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}

export function volumeLabelBoundaryObj({
  map, source, threshold, preview, labelId,
}: {
  map: IntegerVolumeLabelMap | null;
  source: VolumeObject;
  threshold: number;
  preview: boolean;
  labelId: number;
}): { text: string; vertexCount: number; triangleCount: number } {
  const qualification = qualifyVolumeSegmentation(map, source, threshold, preview);
  if (!map || qualification.status !== "current") throw new Error(qualification.reason);
  const spatial = source.spatial;
  if (spatial.centering !== "cell") throw new Error("Boundary OBJ requires a cell-centered Volume grid.");
  const label = map.labels.find(entry => entry.id === labelId);
  if (!label || label.id === 0) throw new Error("Choose a current foreground label to export.");
  if (map.data.length > MAX_LABEL_BOUNDARY_CELLS) {
    throw new Error("Boundary OBJ supports up to 2,097,152 cells in the loaded grid.");
  }

  const grid: Pick<VolumeGrid, "origin" | "spacing" | "direction"> = {
    origin: [...spatial.origin], spacing: [...spatial.spacing], direction: [...spatial.direction],
  };
  const { signedVoxelVolume, voxelVolume, faceAreas } = volumeGridCellMeasures(grid);
  if (![voxelVolume, ...faceAreas].every(value => Number.isFinite(value) && value > 0) || !spatial.origin.every(Number.isFinite)) {
    throw new Error("Boundary OBJ requires a finite, nondegenerate Volume grid transform.");
  }

  let faceCount = 0;
  visitExposedFaces(map, label.id, () => {
    faceCount += 1;
    if (faceCount > MAX_LABEL_BOUNDARY_FACES) throw new Error("Boundary OBJ supports up to 100,000 exposed cell faces.");
  });
  if (faceCount === 0) throw new Error("The selected label has no cells to export.");

  const cornersX = map.dimensions[0] + 1, cornersY = map.dimensions[1] + 1;
  const vertices = new Map<number, { index: number; point: VolumePoint3 }>();
  const vertexLines: string[] = [], triangleLines: string[] = [];
  const vertexAt = ([x, y, z]: VolumePoint3, corner: number) => {
    const i = x + (corner & 1), j = y + ((corner >> 1) & 1), k = z + (corner >> 2);
    const key = i + cornersX * (j + cornersY * k);
    const previous = vertices.get(key);
    if (previous) return previous;
    const point = volumeGridIndexToWorld(grid, [i - 0.5, j - 0.5, k - 0.5]);
    if (!point.every(Number.isFinite)) throw new Error("Boundary vertices exceed the finite coordinate range.");
    const vertex = { index: vertices.size + 1, point };
    vertices.set(key, vertex);
    vertexLines.push(`v ${point.join(" ")}`);
    return vertex;
  };
  visitExposedFaces(map, label.id, (cell, face) => {
    const [a, b, c, d] = face.corners.map(corner => vertexAt(cell, corner));
    const firstArea = twiceTriangleArea(a.point, b.point, c.point);
    const secondArea = twiceTriangleArea(a.point, c.point, d.point);
    if (![firstArea, secondArea].every(value => Number.isFinite(value) && value > 0)) {
      throw new Error("Boundary faces cannot be represented at this grid's world coordinates.");
    }
    if (signedVoxelVolume < 0) {
      triangleLines.push(`f ${a.index} ${c.index} ${b.index}`, `f ${a.index} ${d.index} ${c.index}`);
    } else {
      triangleLines.push(`f ${a.index} ${b.index} ${c.index}`, `f ${a.index} ${c.index} ${d.index}`);
    }
  });

  const provenance = {
    method: "exposed-cell-faces",
    scope: "loaded-grid",
    sourceVolumeId: map.provenance.sourceVolumeId,
    sourceVolumeRevision: map.provenance.sourceVolumeRevision,
    sourceSampledGridRevision: map.provenance.sourceSampledGridRevision,
    labelId: label.id,
    labelName: label.name,
    threshold,
    coordinateSystem: spatial.coordinateSystem,
    positionUnits: spatial.positionUnits,
    grid: { dimensions: spatial.dimensions, ...grid, centering: spatial.centering },
  };
  // The indexed Mesh importer accepts vertices, faces, and comments without welding.
  return {
    text: `# Math3D Volume label boundary\n# provenance ${JSON.stringify(provenance)}\n${vertexLines.join("\n")}\n${triangleLines.join("\n")}\n`,
    vertexCount: vertices.size,
    triangleCount: triangleLines.length,
  };
}
