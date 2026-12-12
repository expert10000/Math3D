import { Vector3 } from 'three';

type Surface = { positions: ArrayLike<number>; indices: ArrayLike<number> | null };

/** Tilt the overview off a coherent sheet while retaining a stable oblique view for folded maps. */
export function complexMapOverviewDirection({ positions, indices }: Surface) {
  const overview = new Vector3(1, .85, 1.12).normalize();
  if (!indices) return overview;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const normal = new Vector3();
  const sum = new Vector3();
  let area = 0;
  const stride = 3 * Math.max(1, Math.ceil(indices.length / 3 / 1024));
  const readVertex = (target: Vector3, index: number) => {
    const offset = indices[index] * 3;
    target.set(positions[offset], positions[offset + 1], positions[offset + 2]);
  };
  for (let i = 0; i + 2 < indices.length; i += stride) {
    readVertex(a, i);
    readVertex(b, i + 1);
    readVertex(c, i + 2);
    normal.crossVectors(b.sub(a), c.sub(a));
    const weight = normal.length();
    if (!Number.isFinite(weight)) continue;
    area += weight;
    sum.add(normal);
  }
  if (sum.length() <= .7 * area) return overview;
  sum.normalize();
  const incidence = overview.dot(sum);
  if (Math.abs(incidence) < .65) overview.addScaledVector(sum, incidence < 0 ? -1.1 : 1.1).normalize();
  return overview;
}
