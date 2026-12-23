import type { SectionVector as V } from "./obliqueSection";
import type { Triangle, TriangleRelation } from "./meshGeometry";

export const predicateMethod = "filtered-orientation/1" as const;
type Sign = -1 | 0 | 1;
export type PredicateEvidence = {
  id: string;
  pairId: string;
  kind: "orient2d" | "plane";
  filtered: Sign | null;
  exact: Sign;
};

// Convert the actual binary64 inputs to integers on a common power-of-two
// grid. Subtract *after* conversion so cancellation in translated coordinates
// cannot turn a small nonzero determinant into an exact zero.
const bits = new DataView(new ArrayBuffer(8));
function dyadic(x: number): [bigint, number] {
  bits.setFloat64(0, Math.abs(x));
  const exponent = (bits.getUint32(0) >>> 20) & 2047;
  const fraction = bits.getBigUint64(0) & ((1n << 52n) - 1n);
  const mantissa = exponent ? (1n << 52n) + fraction : fraction;
  return [x < 0 ? -mantissa : mantissa, Math.max(1, exponent)];
}
function determinant(points: V[], axes: number[]): Sign {
  const values = points.map(p => axes.map(k => dyadic(p[k])));
  let e = 2047;
  for (const row of values) for (const [m, power] of row) if (m) e = Math.min(e, power);
  const [origin, ...others] = values.map(row =>
    row.map(([m, power]) => m ? m << BigInt(power - e) : 0n));
  const [a, b, c] = others.map(row => row.map((x, i) => x - origin[i]));
  const minor = a[0]*b[1] - a[1]*b[0];
  const d = axes.length === 2 ? minor : minor*c[2] +
    (a[1]*b[2] - a[2]*b[1])*c[0] + (a[2]*b[0] - a[0]*b[2])*c[1];
  return d < 0n ? -1 : d > 0n ? 1 : 0;
}

const xyz = [0, 1, 2];
const cross = (a: V, b: V): V => [
  a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0],
];
const delta = (a: V, b: V, scale: number): V =>
  [(a[0]-b[0])/scale, (a[1]-b[1])/scale, (a[2]-b[2])/scale];
function projection(t: Triangle, scale: number) {
  const n = cross(delta(t[1], t[0], scale), delta(t[2], t[0], scale)).map(Math.abs);
  const drop = n.indexOf(Math.max(...n));
  return xyz.filter(i => i !== drop);
}

// Each coordinate difference is divided by the common mesh span. The error
// allowance covers the rounded differences, products and sums in this bounded
// frame (including subnormal residuals). Distance tolerance is a separate
// guard. Exact arithmetic can confirm incidence, never promote a small
// nonzero determinant inside either guard to a determinate side.
type RecordSign = (kind: PredicateEvidence["kind"], filtered: Sign | null, exact: Sign) => void;
export class OrientationFilter {
  readonly scale: number;
  readonly eps: number;
  private readonly record?: RecordSign;
  constructor(scale: number, eps: number, record?: RecordSign) {
    this.scale = scale;
    this.eps = eps;
    this.record = record;
  }

  private decide(points: V[], axes: number[], value: number, magnitude: number, tolerance: number) {
    const guard = 64 * (Number.EPSILON * magnitude + Number.MIN_VALUE);
    let filtered: Sign | null = Math.abs(value) > guard + tolerance ? (value > 0 ? 1 : -1) : null;
    if (filtered === null || this.record) {
      const first = points[0];
      const exact = axes.some(k => points.every(p => p[k] === first[k])) ||
        points.some((p, i) => points.some((q, j) => i < j && axes.every(k => p[k] === q[k])))
        ? 0 : determinant(points, axes);
      if (filtered === null && exact === 0) filtered = 0;
      this.record?.(axes.length === 2 ? "orient2d" : "plane", filtered, exact);
      if (filtered !== exact) return null;
    }
    return filtered;
  }

  orient(a: V, b: V, c: V, axes: number[]) {
    const [i, j] = axes, u = delta(b, a, this.scale), v = delta(c, a, this.scale);
    const x = u[i]*v[j], y = u[j]*v[i];
    return this.decide([a,b,c], axes, x-y, Math.abs(x)+Math.abs(y),
      this.eps * Math.max(Math.hypot(u[i],u[j]), Math.hypot(v[i],v[j])));
  }

  plane(a: V, b: V, c: V, d: V) {
    const u = delta(b,a,this.scale), v = delta(c,a,this.scale), w = delta(d,a,this.scale);
    const n = cross(u,v);
    const value = n[0]*w[0] + n[1]*w[1] + n[2]*w[2];
    const magnitude = Math.hypot(...u)*Math.hypot(...v)*Math.hypot(...w);
    return this.decide([a,b,c,d], xyz, value, magnitude,
      this.eps * Math.max(Math.hypot(...n), Math.hypot(...cross(u,w)), Math.hypot(...cross(v,w))));
  }
}

export type PairPredicates = Pick<OrientationFilter, "scale" | "eps" | "plane" | "orient"> & {
  projection?: (t: Triangle) => number[];
};
type Side = Sign | null;
type Result = TriangleRelation | "expected";
function coplanar(a: Triangle, b: Triangle, shared: V[], f: PairPredicates): Result {
  const axes = f.projection?.(a) ?? projection(a, f.scale);
  let boundary = false, extension = false;
  for (const [t, other] of [[a,b], [b,a]]) {
    for (let i=0; i<3; i++) {
      const x = t[i], y = t[(i+1)%3];
      const interior = f.orient(x,y,t[(i+2)%3],axes);
      const side = other.map(p => f.orient(x,y,p,axes));
      if (!interior || side.includes(null)) return "unresolved";
      if (side.includes(interior)) continue;
      if (!side.includes(0)) return "separated";
      boundary = true;
      // A separating support line can still contain two collinear edges.
      // Compare their one-dimensional intervals to detect an extension
      // beyond a single indexed vertex.
      if (shared.length === 1 && side.filter(s => s === 0).length === 2) {
        const [i,j] = axes, k = Math.abs(x[i]-y[i]) > Math.abs(x[j]-y[j]) ? i : j;
        const line = other.filter((_, n) => side[n] === 0).map(p => p[k]);
        const overlap = Math.min(Math.max(x[k],y[k]),Math.max(...line))
          - Math.max(Math.min(x[k],y[k]),Math.min(...line));
        if (overlap > 0 && overlap/f.scale <= f.eps) return "unresolved";
        if (overlap > 0) extension = true;
      }
    }
  }
  if (!boundary) return "coplanar-overlap";
  return shared.length && !extension ? "expected" : "contact";
}

const spans = (s: Side[]) => s.includes(1) && s.includes(-1);
const same = (a: V, b: V) => a.every((v,k) => v === b[k]);

// A non-coplanar intersection is an interval on the line of the two planes.
// Its endpoints are vertices on the other plane or proper edge cuts. Test
// those endpoints against the other triangle using only determinant signs,
// without constructing a rounded intersection point.
export function filteredPair(a: Triangle, b: Triangle, shared: V[], f: PairPredicates): Result {
  const ha = a.map(p => f.plane(...b,p)), hb = b.map(p => f.plane(...a,p));
  if ([ha,hb].some(h => h.every(s => s === 1) || h.every(s => s === -1))) return "separated";
  if (ha.includes(null) || hb.includes(null)) return "unresolved";
  if (ha.every(s => s === 0) && hb.every(s => s === 0)) return coplanar(a,b,shared,f);
  if (shared.length === 2) return "expected";
  if (shared.length === 1 && [ha,hb].some(h => !spans(h) && h.filter(s => s === 0).length === 1))
    return "expected";

  let touched = false, positiveLength = false;
  for (const [t,other,h] of [[a,b,ha],[b,a,hb]] as const) {
    const axes = f.projection?.(other) ?? projection(other, f.scale);
    let hits = 0;
    for (let i=0; i<3; i++) {
      const j = (i+1)%3;
      if (h[i] !== 0 && h[i]! * h[j]! >= 0) continue;
      if (h[i] === 0 && shared.some(p => same(t[i],p))) { hits++; continue; }
      const sides = other.map((x,k) => {
        const y = other[(k+1)%3];
        return h[i] === 0 ? f.orient(x,y,t[i],axes) : f.plane(t[i],t[j],x,y);
      });
      if (spans(sides)) continue;
      if (sides.includes(null)) return "unresolved";
      hits++;
      touched = true;
      if (!sides.includes(0)) positiveLength = true;
    }
    if (hits === 2) positiveLength = true;
  }
  if (!touched) return shared.length ? "expected" : "separated";
  return spans(ha) && spans(hb) && positiveLength ? "crossing" : "contact";
}
