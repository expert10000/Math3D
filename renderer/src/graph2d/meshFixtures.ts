import type { MeshInput } from "@math3d/core";
export function periodicTorus(): MeshInput {
  const positions: number[] = [],
    indices: number[] = [];
  const id = (i: number, j: number) => (i % 8) * 6 + (j % 6);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 6; j++) {
      const u = (i * Math.PI) / 4,
        v = (j * Math.PI) / 3,
        r = 3 + Math.cos(v);
      positions.push(r * Math.cos(u), r * Math.sin(u), Math.sin(v));
      const a = id(i, j),
        b = id(i + 1, j),
        c = id(i + 1, j + 1),
        d = id(i, j + 1);
      indices.push(a, b, c, a, c, d);
    }
  return { positions, indices };
}
