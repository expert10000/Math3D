import { curveTerms } from "./planeCurveEvidence";

export type AreaWindow = { xmin: number; xmax: number; ymin: number; ymax: number; depth: number };
type Region = "positive" | "negative" | "unresolved";
type Cell = { x: number; y: number; size: number };
type Bounds = [bigint, bigint];
const budget = 8193;
function powerBounds(lo: bigint, hi: bigint): Bounds[] {
  const powers: Bounds[] = [[1n, 1n]];
  let a = 1n,
    b = 1n;
  for (let k = 1; k <= 8; k++) {
    a *= lo;
    b *= hi;
    powers.push(k % 2 ? [a, b] : [lo <= 0n && hi >= 0n ? 0n : a < b ? a : b, a > b ? a : b]);
  }
  return powers;
}

// Grid coordinates are integers in [0,2^depth]. Scale all monomials by
// the same positive denominator to keep each cell sign decision exact.
export function boundImplicitArea(source: string, window: AreaWindow) {
  const { xmin, xmax, ymin, ymax, depth } = window;
  if (
    ![xmin, xmax, ymin, ymax].every((v) => Number.isInteger(v) && Math.abs(v) <= 1000) ||
    xmin >= xmax ||
    ymin >= ymax ||
    !Number.isInteger(depth) ||
    depth < 1 ||
    depth > 8
  )
    throw Error("Use increasing integer bounds from −1000 to 1000 and a depth of 1–8.");
  const grid = 2 ** depth,
    w = xmax - xmin,
    h = ymax - ymin;
  const terms = curveTerms(source).map(([i, j, k]) => ({
    i,
    j,
    c: BigInt(k) * BigInt(grid) ** BigInt(8 - i - j),
  }));
  function classify({ x, y, size }: Cell): Region {
    const px = powerBounds(BigInt(xmin * grid + x * w), BigInt(xmin * grid + (x + size) * w));
    const py = powerBounds(BigInt(ymin * grid + y * h), BigInt(ymin * grid + (y + size) * h));
    let low = 0n,
      high = 0n;
    for (const { i, j, c } of terms) {
      const [a, b] = px[i],
        [d, e] = py[j];
      const products = [a * d, a * e, b * d, b * e];
      const min = products.reduce((v, p) => (p < v ? p : v)),
        max = products.reduce((v, p) => (p > v ? p : v));
      low += c * (c < 0n ? max : min);
      high += c * (c < 0n ? min : max);
    }
    return low > 0n ? "positive" : high < 0n ? "negative" : "unresolved";
  }
  const queue: Cell[] = [{ x: 0, y: 0, size: grid }];
  const leaves: (Cell & { region: Region })[] = [];
  const counts = { positive: 0, negative: 0, unresolved: 0 };
  let limited = false;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i],
      region = classify(cell);
    if (region === "unresolved" && cell.size > 1) {
      if (queue.length + 4 <= budget) {
        const size = cell.size / 2;
        for (const y of [cell.y, cell.y + size])
          for (const x of [cell.x, cell.x + size]) queue.push({ x, y, size });
        continue;
      }
      limited = true;
    }
    leaves.push({ ...cell, region });
    counts[region] += cell.size ** 2;
  }
  const denominator = grid ** 2;
  const area = (region: "positive" | "negative") => {
    const lower = counts[region] * w * h,
      upper = lower + counts.unresolved * w * h;
    return { lower, upper, min: lower / denominator, max: upper / denominator };
  };
  const summary = {
    format: "Math3D/implicit-area/1",
    source,
    window: { xmin, xmax, ymin, ymax, depth },
    denominator,
    negative: area("negative"),
    positive: area("positive"),
    unresolvedArea: (counts.unresolved * w * h) / denominator,
    visited: queue.length,
    limited,
  };
  return { grid, leaves, summary };
}
export function verifyImplicitArea(raw: string, source: string, window: AreaWindow) {
  if (raw.length > 32768) throw Error("Area file too large.");
  const { summary } = boundImplicitArea(source, window);
  if (JSON.stringify(summary) !== raw.trim())
    throw Error("Area evidence differs from this equation or window.");
  return summary;
}
