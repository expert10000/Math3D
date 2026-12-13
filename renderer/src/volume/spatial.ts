import type { VolumeGrid } from "../scene/datasets";

export type VolumePoint3 = [number, number, number];
export type VolumeMatrix3 = [number, number, number, number, number, number, number, number, number];

export const IDENTITY_VOLUME_DIRECTION: VolumeMatrix3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const directionOf = (grid: Pick<VolumeGrid, "direction">): VolumeMatrix3 =>
  grid.direction ? [...grid.direction] : [...IDENTITY_VOLUME_DIRECTION];

const multiplyMatrixVector = (matrix: VolumeMatrix3, vector: VolumePoint3): VolumePoint3 => [
  matrix[0] * vector[0] + matrix[1] * vector[1] + matrix[2] * vector[2],
  matrix[3] * vector[0] + matrix[4] * vector[1] + matrix[5] * vector[2],
  matrix[6] * vector[0] + matrix[7] * vector[1] + matrix[8] * vector[2],
];

const inverseMatrix = (matrix: VolumeMatrix3): VolumeMatrix3 | null => {
  const [a, b, c, d, e, f, g, h, i] = matrix;
  const A = e * i - f * h;
  const B = c * h - b * i;
  const C = b * f - c * e;
  const D = f * g - d * i;
  const E = a * i - c * g;
  const F = c * d - a * f;
  const G = d * h - e * g;
  const H = b * g - a * h;
  const I = a * e - b * d;
  const determinant = a * A + b * D + c * G;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return null;
  const inv = 1 / determinant;
  return [A * inv, B * inv, C * inv, D * inv, E * inv, F * inv, G * inv, H * inv, I * inv];
};

export const volumeGridIndexToWorld = (
  grid: Pick<VolumeGrid, "origin" | "spacing" | "direction">,
  index: VolumePoint3
): VolumePoint3 => {
  const origin = grid.origin ?? [0, 0, 0];
  const spacing = grid.spacing ?? [1, 1, 1];
  const offset: VolumePoint3 = [index[0] * spacing[0], index[1] * spacing[1], index[2] * spacing[2]];
  const rotated = multiplyMatrixVector(directionOf(grid), offset);
  return [origin[0] + rotated[0], origin[1] + rotated[1], origin[2] + rotated[2]];
};

export const volumeWorldToGridIndex = (
  grid: Pick<VolumeGrid, "origin" | "spacing" | "direction">,
  world: VolumePoint3
): VolumePoint3 => {
  const origin = grid.origin ?? [0, 0, 0];
  const spacing = grid.spacing ?? [1, 1, 1];
  const inverse = inverseMatrix(directionOf(grid));
  if (!inverse) return [Number.NaN, Number.NaN, Number.NaN];
  const local = multiplyMatrixVector(inverse, [world[0] - origin[0], world[1] - origin[1], world[2] - origin[2]]);
  return [
    spacing[0] ? local[0] / spacing[0] : Number.NaN,
    spacing[1] ? local[1] / spacing[1] : Number.NaN,
    spacing[2] ? local[2] / spacing[2] : Number.NaN,
  ];
};

export const volumeIndexInside = (dims: VolumePoint3, index: VolumePoint3, epsilon = 1e-6): boolean =>
  index.every((value, axis) => Number.isFinite(value) && value >= -epsilon && value <= dims[axis] - 1 + epsilon);

export const clampVolumeIndex = (dims: VolumePoint3, index: VolumePoint3): VolumePoint3 => [
  Math.min(Math.max(0, dims[0] - 1), Math.max(0, index[0])),
  Math.min(Math.max(0, dims[1] - 1), Math.max(0, index[1])),
  Math.min(Math.max(0, dims[2] - 1), Math.max(0, index[2])),
];

export const nearestVolumeVoxel = (dims: VolumePoint3, index: VolumePoint3): VolumePoint3 => {
  const clamped = clampVolumeIndex(dims, index);
  return [Math.round(clamped[0]), Math.round(clamped[1]), Math.round(clamped[2])];
};

export const volumeDirectionColumns = (grid: Pick<VolumeGrid, "direction">): [VolumePoint3, VolumePoint3, VolumePoint3] => {
  const d = directionOf(grid);
  return [
    [d[0], d[3], d[6]],
    [d[1], d[4], d[7]],
    [d[2], d[5], d[8]],
  ];
};

/** Volume and the three pairs of face areas for one physical grid cell. */
export function volumeGridCellMeasures(grid: Pick<VolumeGrid, "spacing" | "direction">) {
  const spacing = grid.spacing ?? [1, 1, 1];
  const [x, y, z] = volumeDirectionColumns(grid).map(([a, b, c], axis): VolumePoint3 => [
    a * spacing[axis], b * spacing[axis], c * spacing[axis],
  ]);
  const cross = ([ax, ay, az]: VolumePoint3, [bx, by, bz]: VolumePoint3): VolumePoint3 => [
    ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx,
  ];
  const normalX = cross(y, z);
  const signedVoxelVolume = x[0] * normalX[0] + x[1] * normalX[1] + x[2] * normalX[2];
  return {
    signedVoxelVolume,
    voxelVolume: Math.abs(signedVoxelVolume),
    faceAreas: [Math.hypot(...normalX), Math.hypot(...cross(z, x)), Math.hypot(...cross(x, y))] as VolumePoint3,
  };
}

/** Convert derivatives along the physical index axes into a world-space gradient. */
export const volumeLocalGradientToWorld = (
  grid: Pick<VolumeGrid, "direction">,
  localGradient: VolumePoint3
): VolumePoint3 => {
  const inverse = inverseMatrix(directionOf(grid));
  if (!inverse) return [Number.NaN, Number.NaN, Number.NaN];
  return [
    inverse[0] * localGradient[0] + inverse[3] * localGradient[1] + inverse[6] * localGradient[2],
    inverse[1] * localGradient[0] + inverse[4] * localGradient[1] + inverse[7] * localGradient[2],
    inverse[2] * localGradient[0] + inverse[5] * localGradient[1] + inverse[8] * localGradient[2],
  ];
};


/** Column-major affine matrix for a unit texture box (or a centered unit cube). */
export const volumeBoxToWorldMatrix = (grid: VolumeGrid, centered = false): number[] => {
  const columns = volumeDirectionColumns(grid);
  const span = grid.dims.map((n, axis) => (grid.spacing?.[axis] ?? 1) * Math.max(1e-6, n - 1));
  const origin = volumeGridIndexToWorld(grid, centered ? grid.dims.map(n => (n - 1) / 2) as VolumePoint3 : [0, 0, 0]);
  return [
    ...columns[0].map(v => v * span[0]), 0,
    ...columns[1].map(v => v * span[1]), 0,
    ...columns[2].map(v => v * span[2]), 0,
    ...origin, 1,
  ];
};


/** Orient an extractor's axis-aligned physical coordinates about the grid origin. */
export const orientVolumeMesh = <T extends { positions: Float32Array; indices: Uint32Array; normals?: Float32Array }>(
  mesh: T, grid: Pick<VolumeGrid, "origin" | "direction">,
): T => {
  if (!grid.direction) return mesh;
  const d = grid.direction, origin = grid.origin ?? [0, 0, 0];
  const normalAxes = ([0, 1, 2] as const).map(axis => volumeLocalGradientToWorld(grid,
    [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0]));
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const local: VolumePoint3 = [mesh.positions[i] - origin[0], mesh.positions[i+1] - origin[1], mesh.positions[i+2] - origin[2]];
    const world = multiplyMatrixVector(d, local);
    for (let axis = 0; axis < 3; axis++) mesh.positions[i+axis] = origin[axis] + world[axis];
  }
  if (mesh.normals) for (let i = 0; i < mesh.normals.length; i += 3) {
    const normal = [0, 1, 2].map(axis => normalAxes.reduce((sum, column, local) => sum + column[axis] * mesh.normals![i+local], 0));
    const length = Math.hypot(...normal) || 1;
    for (let axis = 0; axis < 3; axis++) mesh.normals[i+axis] = normal[axis] / length;
  }
  const det = d[0]*(d[4]*d[8]-d[5]*d[7])-d[1]*(d[3]*d[8]-d[5]*d[6])+d[2]*(d[3]*d[7]-d[4]*d[6]);
  if (det < 0) for (let i = 0; i < mesh.indices.length; i += 3)
    [mesh.indices[i+1], mesh.indices[i+2]] = [mesh.indices[i+2], mesh.indices[i+1]];
  return mesh;
};
