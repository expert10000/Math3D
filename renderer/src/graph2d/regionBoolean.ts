import type { boundImplicitArea } from "./implicitArea";
type Bounds = ReturnType<typeof boundImplicitArea>;
type Sign = "positive" | "negative";
export const regionOps = ["union", "intersection", "difference", "xor"] as const;
export type Combination = { operation: (typeof regionOps)[number]; source: string; sign: Sign };
function truth(op: Combination["operation"], a: boolean, b: boolean) {
  switch (op) {
    case "union":
      return a || b;
    case "intersection":
      return a && b;
    case "difference":
      return a && !b;
    case "xor":
      return a !== b;
    default:
      throw Error("Invalid Boolean operation");
  }
}
// Bit 0 allows outside, bit 1 allows inside. Unresolved cells admit both.
function possibilities(b: Bounds, sign: Sign) {
  const result = new Uint8Array(b.grid * b.grid);
  for (const { x, y, size, region } of b.leaves)
    for (let row = y; row < y + size; row++)
      result.fill(
        region === "unresolved" ? 3 : region === sign ? 2 : 1,
        row * b.grid + x,
        row * b.grid + x + size,
      );
  return result;
}
export function combineGrid(A: Bounds, sign: Sign, a: Uint8Array, B: Bounds, b: Uint8Array, op: Combination) {
  const left = possibilities(A, sign),
    right = possibilities(B, op.sign);
  let lo = 0,
    hi = 0;
  const mask = a.map((v, k) => {
    let bits = 0;
    for (const x of [0, 1])
      for (const y of [0, 1])
        if (left[k] & (1 << x) && right[k] & (1 << y)) bits |= truth(op.operation, !!x, !!y) ? 2 : 1;
    if (bits === 2) lo++;
    if (bits & 2) hi++;
    return +truth(op.operation, !!v, !!b[k]);
  });
  const { xmin, xmax, ymin, ymax } = A.summary.window;
  const dA = ((xmax - xmin) * (ymax - ymin)) / mask.length;
  return { mask, min: lo * dA, max: hi * dA, limited: A.summary.limited || B.summary.limited };
}
