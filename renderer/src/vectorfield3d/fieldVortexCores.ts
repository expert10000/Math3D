import { analyzeVectorField3DDifferential, evaluateAdvancedTensorMeasures, vectorFieldDerivedShape,
  type VectorField3DClipBounds, type VectorField3DDocument } from "@math3d/core";

type Point = readonly [number, number, number];
export function extractFieldVortexCandidates(document: VectorField3DDocument,
  clip: VectorField3DClipBounds, axis: 0 | 1 | 2, resolution: number, minimumContrast: number) {
  if (document.source.field.kind !== "expressions")
    throw new TypeError("Core scans currently require an analytic Cartesian vector field.");
  if (!Number.isInteger(resolution) || resolution < 5 || resolution > 13 || resolution % 2 !== 1 ||
      ![0, 1, 2].includes(axis) || !(minimumContrast >= 0))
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
    return contrast > minimumContrast ? [{ ...cell, contrast }] : [];
  });
  return { candidates, valid, sampled: cells.length, resolution, axis, clip,
    source: document.identity, description: "Transverse sampled Q maxima with negative lambda-2" };
}
