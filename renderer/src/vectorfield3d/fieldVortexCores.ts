import { analyzeVectorField3DDifferential, evaluateAdvancedTensorMeasures, vectorFieldDerivedShape,
  type VectorField3DClipBounds, type VectorField3DDocument } from "@math3d/core";

type Point = readonly [number, number, number];
type GridIndex = readonly [slice: number, transverseU: number, transverseV: number];

/** Match only unique mutual nearest neighbours in adjacent sampled planes. */
export function linkVortexCandidates(indices: readonly GridIndex[], maxShift: number): number[][] {
  if (!Number.isFinite(maxShift) || maxShift < 0 || maxShift > 2)
    throw new RangeError("Core linking requires a transverse jump limit from 0 to 2 cells.");
  const planes = new Map<number, number[]>();
  indices.forEach(([plane], index) => {
    const members = planes.get(plane);
    if (members) members.push(index); else planes.set(plane, [index]);
  });
  const nearest = (index: number, candidates: readonly number[]) => {
    const [, u, v] = indices[index]!;
    let best = Infinity, match = -1;
    for (const other of candidates) {
      const [, x, y] = indices[other]!;
      const squared = (x - u) ** 2 + (y - v) ** 2;
      if (squared > maxShift ** 2) continue;
      if (squared < best) { best = squared; match = other; }
      else if (squared === best) match = -1;
    }
    return match;
  };
  const next = new Map<number, number>(), incoming = new Set<number>();
  for (const [plane, lower] of planes) {
    const upper = planes.get(plane + 1);
    if (!upper) continue;
    for (const i of lower) {
      const j = nearest(i, upper);
      if (j >= 0 && nearest(j, lower) === i) { next.set(i, j); incoming.add(j); }
    }
  }
  return [...next.keys()].filter(start => !incoming.has(start)).map(start => {
    const chain = [start];
    for (let index = next.get(start); index !== undefined; index = next.get(index)) chain.push(index);
    return chain;
  });
}

export function extractFieldVortexCandidates(document: VectorField3DDocument,
  clip: VectorField3DClipBounds, axis: 0 | 1 | 2, resolution: number, minimumContrast: number,
  maxShift = Math.SQRT2) {
  if (document.source.field.kind !== "expressions")
    throw new TypeError("Core scans currently require an analytic Cartesian vector field.");
  if (!Number.isInteger(resolution) || resolution < 5 || resolution > 13 || resolution % 2 !== 1 ||
      ![0, 1, 2].includes(axis) || !Number.isFinite(minimumContrast) || minimumContrast < 0)
    throw new RangeError("Choose an odd transverse grid from 5 to 13 samples and a finite contrast.");
  const shape = vectorFieldDerivedShape(document);
  const coordinate = (i: number, k: number) => clip[i]![0] + (clip[i]![1] - clip[i]![0]) * k / (resolution - 1);
  const [u, v] = [0, 1, 2].filter(i => i !== axis) as [number, number];
  let valid = 0;
  const cells = Array.from({ length: resolution ** 3 }, (_, i) => {
    const point = [0, 0, 0];
    point[axis] = coordinate(axis, Math.floor(i / (resolution ** 2)));
    point[u] = coordinate(u, Math.floor(i / resolution) % resolution);
    point[v] = coordinate(v, i % resolution);
    const differential = analyzeVectorField3DDifferential(document, point as unknown as Point);
    if (!differential.jacobian || !differential.curl) return null;
    const measures = evaluateAdvancedTensorMeasures(differential.jacobian, shape);
    if (measures.qCriterion.value === null || measures.lambda2.value === null) return null;
    valid++;
    return { position: point as unknown as Point, q: measures.qCriterion.value,
      lambda2: measures.lambda2.value, vorticity: differential.curl };
  });
  const candidates = cells.flatMap((cell, index) => {
    const i = Math.floor(index / resolution) % resolution, j = index % resolution;
    if (!cell || !(cell.q > 0) || !(cell.lambda2 < 0) || !i || !j ||
        i === resolution - 1 || j === resolution - 1) return [];
    const neighbors = [-resolution, -1, 1, resolution].map(offset => cells[index + offset]);
    if (neighbors.some(n => !n)) return [];
    const contrast = Math.min(...neighbors.map(n => cell.q - n!.q));
    const gridIndex: GridIndex = [Math.floor(index / resolution ** 2), i, j];
    return contrast > minimumContrast ? [{ ...cell, contrast, gridIndex }] : [];
  });
  const traces = linkVortexCandidates(candidates.map(candidate => candidate.gridIndex), maxShift);
  return { candidates, traces, valid, sampled: cells.length, resolution, axis, clip, minimumContrast, maxShift,
    axes: document.source.axes, qUnit: `((${shape.unit})/(${shape.axes[0]!.unit}))²`,
    source: document.identity, description: "Transverse sampled Q maxima with negative lambda-2, linked by mutual proximity" };
}
