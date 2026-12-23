// A common binary exponent makes each input coordinate an integer without
// rounding. All incidence and signed-volume tests use this lattice.
export type Point3 = [bigint, bigint, bigint];
export const minus = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross3 = (a: Point3, b: Point3): Point3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot3 = (a: Point3, b: Point3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const det3 = (a: Point3, b: Point3, c: Point3) => dot3(cross3(a, b), c);
export const side = (x: bigint) => (x < 0n ? -1 : x > 0n ? 1 : 0);
export function integerGrid(positions: number[]) {
  const view = new DataView(new ArrayBuffer(8));
  let exponent = 0;
  const parts = positions.map((x) => {
    if (!Number.isFinite(x)) throw Error("Nonfinite coordinate");
    if (!x) return { m: 0n, e: 0 };
    view.setFloat64(0, Math.abs(x));
    const bits = view.getBigUint64(0),
      k = Number(bits >> 52n);
    let m = (bits & ((1n << 52n) - 1n)) + (k ? 1n << 52n : 0n),
      e = Math.max(1, k) - 1075;
    while (!(m & 1n)) {
      m >>= 1n;
      e++;
    }
    exponent = Math.min(e, exponent);
    return { m: x < 0 ? -m : m, e };
  });
  const coords = parts.map(({ m, e }) => m << BigInt(e - exponent));
  const points: Point3[] = [];
  for (let i = 0; i < coords.length; i += 3) points.push([coords[i], coords[i + 1], coords[i + 2]]);
  return { points, exponent };
}
// Round once to binary64, including subnormals and ties to even. Rounding
// numerator and denominator separately can move a shared cut by one ULP.
export function displayRatio(n: bigint, d: bigint, exponent: number) {
  if (!n) return 0;
  const abs = n < 0n ? -n : n;
  let top = abs.toString(2).length - d.toString(2).length;
  if (top <= 0 && (abs << BigInt(-top)) < d) top--;
  else if (top > 0 && abs < (d << BigInt(top))) top--;
  const unit = Math.max(-1074, exponent + top - 52);
  const a = abs << BigInt(Math.max(0, exponent - unit));
  const b = d << BigInt(Math.max(0, unit - exponent));
  let m = a / b;
  const twice = 2n * (a % b);
  if (twice > b || (twice === b && (m & 1n))) m++;
  return Number(n < 0n ? -m : m) * 2 ** unit;
}
