import { translateCurve } from "./implicitPoint";

// Ascending powers of t. All sign decisions, including endpoint decisions,
// use integers. Binary64 is only used to place the markers.
type Poly = bigint[];
const scale = 1n << 36n;
const abs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint) {
  while (b) [a, b] = [b, a % b];
  return abs(a);
}
function trim(p: Poly) {
  while (p.length && p.at(-1) === 0n) p.pop();
  return p;
}
function derivative(p: Poly) {
  return p.slice(1).map((a, i) => a * BigInt(i + 1));
}
function negativeRemainder(a: Poly, b: Poly) {
  let r = a.slice();
  const leading = b[b.length - 1],
    sign = leading < 0n ? -1n : 1n;
  while (r.length >= b.length) {
    const shift = r.length - b.length,
      top = r[r.length - 1];
    // Multiply by |leading|, never change the sign of a Sturm chain member.
    r = trim(r.map((c, i) => abs(leading) * c - sign * top * (b[i - shift] ?? 0n)));
    const factor = r.reduce(gcd, 0n);
    if (factor > 1n) r = r.map((x) => x / factor);
  }
  return r.map((x) => -x);
}
function sturm(p: Poly) {
  const chain = [p, derivative(p)];
  while (true) {
    const q = negativeRemainder(chain[chain.length - 2], chain[chain.length - 1]);
    if (!q.length) return chain;
    chain.push(q);
  }
}
function at(p: Poly, n: bigint) {
  let r = 0n,
    k = 1n;
  for (let i = p.length - 1; i >= 0; i--) {
    r = r * n + p[i] * k;
    k *= scale;
  }
  return r;
}
function variations(chain: Poly[], n: bigint) {
  let prev = 0,
    v = 0;
  for (let p of chain) {
    // Use the right limit so V(a)-V(b) counts (a,b], also at multiple roots.
    let y = at(p, n);
    while (!y) {
      p = derivative(p);
      y = at(p, n);
    }
    const sign = y > 0n ? 1 : -1;
    if (prev && prev !== sign) v++;
    prev = sign;
  }
  return v;
}

export type SectionInput = {
  source: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  min: number;
  max: number;
};
export function curveSection(input: SectionInput) {
  const { source, x, y, dx, dy, min, max } = input;
  if (
    ![dx, dy, min, max].every((v) => Number.isInteger(v) && Math.abs(v) <= 100) ||
    min >= max ||
    (!dx && !dy)
  )
    throw Error("Use a nonzero direction and increasing limits, all integers from −100 to 100.");
  const { c } = translateCurve(source, x, y);
  const p = Array<bigint>(9).fill(0n);
  for (let i = 0; i < 9; i++)
    for (let j = 0; i + j <= 8; j++) p[i + j] += c[i][j] * BigInt(dx) ** BigInt(i) * BigInt(dy) ** BigInt(j);
  trim(p);
  const roots: {
    lo: string;
    hi: string;
    count: number;
    order: number | null;
    exact: boolean;
    t: number;
    point: number[];
  }[] = [];
  const base = {
    input: { source, x, y, dx, dy, min, max },
    coefficients: p.map(String),
    denominator: String(scale),
    roots,
  };
  if (!p.length) return { ...base, status: "line component" as const };
  const chains: Poly[][] = [];
  // The last nonzero remainder is gcd(p,p'). Repeat to count multiplicities.
  for (let q = p; q.length > 1; ) {
    const chain = sturm(q);
    chains.push(chain);
    q = chain[chain.length - 1];
  }
  function emit(lo: bigint, hi: bigint, count: number) {
    const exact = count === 1 && at(p, hi) === 0n;
    const t = Number(exact ? hi * 2n : lo + hi) / (2 * Number(scale));
    const order =
      count > 1
        ? null
        : chains.filter((chain) =>
            exact ? at(chain[0], hi) === 0n : variations(chain, lo) > variations(chain, hi),
          ).length;
    roots.push({
      lo: String(exact ? hi : lo),
      hi: String(hi),
      count,
      order,
      exact,
      t,
      point: [x + t * dx, y + t * dy],
    });
  }
  if (chains.length) {
    const first = BigInt(min) * scale,
      last = BigInt(max) * scale;
    if (at(p, first) === 0n) emit(first, first, 1);
    function split(a: bigint, b: bigint, l: number, r: number) {
      if (l === r) return;
      if (b - a === 1n || (l - r === 1 && at(p, b) === 0n)) {
        emit(a, b, l - r);
        return;
      }
      const mid = a + (b - a) / 2n,
        v = variations(chains[0], mid);
      split(a, mid, l, v);
      split(mid, b, v, r);
    }
    split(first, last, variations(chains[0], first), variations(chains[0], last));
  }
  return {
    ...base,
    status: roots.some((r) => r.count > 1) ? ("unresolved cluster" as const) : ("complete" as const),
  };
}
export function archiveSection(input: SectionInput) {
  return JSON.stringify({ format: "Math3D/curve-section/1", ...curveSection(input) });
}
export function restoreSection(raw: string, source: string) {
  if (raw.length > 32768) throw Error("Section file too large.");
  const { input } = JSON.parse(raw);
  if (input?.source !== source || archiveSection(input) !== raw.trim())
    throw Error("Section no longer matches the selected equation or evidence.");
  return curveSection(input);
}
