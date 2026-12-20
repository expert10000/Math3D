import { curveContainsParameter, type CurveDomain, type CurvePoint } from "../model";
import { addPoint, distancePoint, finitePoint, lengthPoint, scalePoint, subPoint } from "../utils/vector";

type Order = 1 | 2 | 3;
const factorial = [1, 1, 2, 6];
const defaultStep = [0, 2e-4, 5e-4, 2e-3];

/** Differentiate the interpolating polynomial on actual, distinct floating-point
 * nodes. Shift the entire stencil near an endpoint, never clamp individual nodes.
 * Subtract the central value before differencing to reduce cancellation. */
export function finiteDifference(curve: {domain: CurveDomain; eval: (t:number) => CurvePoint}, t: number, order: Order, step?: number) {
  const { tMin, tMax } = curve.domain;
  const span = tMax - tMin;
  const h = Math.min(step ?? defaultStep[order]! * span, span / 8);
  if (!(h > 0) || !Number.isFinite(h) || !curveContainsParameter(curve.domain, t))
    throw new RangeError("Invalid derivative step or parameter.");
  const center = curve.eval(t);
  const estimate = (size: number) => {
    const left = t - 2*size > tMin ? 2 : t - size > tMin ? 1 : 0;
    const start = t + (4-left)*size < tMax ? -left : t + size < tMax ? -3 : -4;
    const offsets: number[] = [];
    const differences: CurvePoint[] = [];
    let magnitude = 0;
    for (let j = start; j <= start + 4; j++) {
      const node = t + j * size;
      const offset = (node - t) / size;
      if (!curveContainsParameter(curve.domain, node) ||
          (offsets.length && offset <= offsets[offsets.length - 1]!))
        throw new RangeError("Insufficient distinct nodes for curve derivative.");
      offsets.push(offset);
      const value = j === 0 ? center : curve.eval(node);
      if (!finitePoint(value)) throw new RangeError("Non-finite derivative sample.");
      magnitude = Math.max(magnitude, lengthPoint(value));
      differences.push(subPoint(value, center));
    }
    // Newton divided differences, followed by Horner evaluation of the
    // requested Taylor coefficient at zero in normalized coordinates.
    for (let k = 1; k < 5; k++)
      for (let i = 4; i >= k; i--)
        differences[i] = scalePoint(subPoint(differences[i]!, differences[i-1]!), 1/(offsets[i]!-offsets[i-k]!));
    const coefficients = [differences[4]!, ...Array.from({length:order}, () => scalePoint(center,0))];
    for (let i = 3; i >= 0; i--) {
      for (let k = order; k > 0; k--)
        coefficients[k] = subPoint(coefficients[k-1]!, scalePoint(coefficients[k]!, offsets[i]!));
      coefficients[0] = subPoint(differences[i]!, scalePoint(coefficients[0]!, offsets[i]!));
    }
    const value = scalePoint(coefficients[order]!, factorial[order]! / size**order);
    if (!finitePoint(value)) throw new RangeError("Unresolved curve derivative.");
    return {value, roundoff: 128 * Number.EPSILON * magnitude / size**order};
  };
  const full = estimate(h), half = estimate(h/2);
  const error = distancePoint(full.value, half.value);
  if (error > half.roundoff + 0.01 * Math.max(lengthPoint(half.value),lengthPoint(full.value)))
    throw new RangeError("Unstable curve derivative under step refinement.");
  return error <= half.roundoff ? full.value : half.value;
}
