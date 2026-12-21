import { computeMeshCurvatureWithAreas } from "./meshDifferentialGeometry";
import { createAtlasReference } from "./mathematicalSurfaceAtlas";

export const torusMeshSides = [8, 16, 32, 64] as const;
export function torusMeshCommand(R: number, r: number, n: number) {
  createAtlasReference("torus", { R, r });
  if (R > 100 * r || !torusMeshSides.some((x) => x === n))
    throw Error("Use R/r ≤ 100 and 8, 16, 32 or 64 segments per axis.");
  return "M3DTorusMeshStudy[" + [R, r, n].join(",") + "]";
}

// Both parameter axes wrap without duplicated seam vertices. The ordered
// triangles follow du × dv, which points outward on the ring torus.
export function ringTriangleMesh(R: number, r: number, n: number) {
  torusMeshCommand(R, r, n);
  const positions = new Float32Array(3 * n * n),
    indices = new Uint32Array(6 * n * n);
  for (let i = 0; i < n; i++) {
    const u = (2 * Math.PI * i) / n;
    for (let j = 0; j < n; j++) {
      const v = (2 * Math.PI * j) / n,
        radial = R + r * Math.cos(v);
      const a = i * n + j,
        b = ((i + 1) % n) * n + j,
        c = ((i + 1) % n) * n + ((j + 1) % n),
        d = i * n + ((j + 1) % n);
      positions.set([radial * Math.cos(u), radial * Math.sin(u), r * Math.sin(v)], 3 * a);
      indices.set([a, b, c, a, c, d], 6 * a);
    }
  }
  return { positions, indices };
}

function measure(R: number, r: number, n: number) {
  const mesh = ringTriangleMesh(R, r, n);
  const fieldData = computeMeshCurvatureWithAreas(mesh);
  if (!fieldData) throw Error("Mesh curvature unavailable.");
  const { field, dualArea } = fieldData;
  const s = field.summary;
  if (
    s.boundaryVertexCount ||
    s.nonManifoldVertexCount ||
    s.inconsistentOrientationVertexCount ||
    s.degenerateFaceCount ||
    s.invalidFaceCount ||
    s.orientationFlipped ||
    s.faceCount !== 2 * n * n
  )
    throw Error("Closed outward mesh required.");
  const { positions: p, indices: t } = mesh;
  let volume6 = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i],
      b = 3 * t[i + 1],
      c = 3 * t[i + 2];
    volume6 +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  const area = dualArea.reduce((sum, a) => sum + a, 0),
    volume = volume6 / 6;
  if (!(volume > 0 && area > 0)) throw Error("Invalid oriented measures.");
  // Every edge has two incidences in this checked closed triangular grid.
  const edges = (3 * s.faceCount) / 2,
    chi = s.vertexCount - edges + s.faceCount;
  const gaussian =
    s.validVertexCount === s.vertexCount ? dualArea.reduce((sum, a, i) => sum + a * field.K[i], 0) : null;
  const curvature = (i: number) => (field.validMask[i] ? field.K[i] : null);
  return {
    n,
    vertices: s.vertexCount,
    edges,
    faces: s.faceCount,
    chi,
    area,
    volume,
    validVertices: s.validVertexCount,
    outerK: curvature(0),
    innerK: curvature(n / 2),
    gaussian,
    gaussBonnetError: gaussian === null ? null : Math.abs(gaussian - 2 * Math.PI * chi),
  };
}

export function torusMeshStudy(R: number, r: number, n: number, signal?: AbortSignal) {
  const command = torusMeshCommand(R, r, n);
  const reference = {
    area: 4 * Math.PI ** 2 * R * r,
    volume: 2 * Math.PI ** 2 * R * r * r,
    outerK: 1 / (r * (R + r)),
    innerK: -1 / (r * (R - r)),
  };
  const levels = torusMeshSides
    .filter((size) => size <= n)
    .map((size) => {
      if (signal?.aborted) throw Error("LANG010 Cancelled");
      const level = measure(R, r, size);
      return {
        ...level,
        relativeAreaError: Math.abs(level.area / reference.area - 1),
        relativeVolumeError: Math.abs(level.volume / reference.volume - 1),
      };
    });
  return { schema: "math3d.torus-mesh/1" as const, R, r, n, command, reference, levels };
}
export type TorusMeshStudy = ReturnType<typeof torusMeshStudy>;

export function torusMeshOBJ(R: number, r: number, n: number) {
  const { positions, indices } = ringTriangleMesh(R, r, n);
  const lines = ["# " + torusMeshCommand(R, r, n), "o ring"];
  for (let i = 0; i < positions.length; i += 3)
    lines.push("v " + positions[i] + " " + positions[i + 1] + " " + positions[i + 2]);
  for (let i = 0; i < indices.length; i += 3)
    lines.push("f " + (indices[i] + 1) + " " + (indices[i + 1] + 1) + " " + (indices[i + 2] + 1));
  return lines.join("\n") + "\n";
}
