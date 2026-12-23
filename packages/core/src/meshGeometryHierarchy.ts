import type { SectionVector as V } from "./obliqueSection";
type Bounds = {lo: V; hi: V};
type Leaf = Bounds & {id: number};
type Node = Bounds & ({count: number; left: Node; right: Node} | {count: 1; id: number});
export type GeometryStrategy = "sweep" | "bvh";
const axes = [0,1,2];

// Stable longest-axis median split. Unique source face IDs break ties even
// for identical boxes. A single face per leaf makes subtree pair counts exact.
function build(faces: Leaf[], signal?: AbortSignal): Node {
  if (faces.length === 1) return {...faces[0], count: 1};
  signal?.throwIfAborted();
  const lo: V = [Infinity,Infinity,Infinity], hi: V = [-Infinity,-Infinity,-Infinity];
  for (const f of faces) for (const k of axes) {
    lo[k] = Math.min(lo[k], f.lo[k]);
    hi[k] = Math.max(hi[k], f.hi[k]);
  }
  const spans = hi.map((x,k) => x-lo[k]);
  const k = spans.indexOf(Math.max(...spans));
  faces.sort((a,b) => (a.lo[k]+a.hi[k]) - (b.lo[k]+b.hi[k]) || a.id-b.id);
  const mid = Math.floor(faces.length/2);
  return {lo,hi,count:faces.length,left:build(faces.slice(0,mid),signal),right:build(faces.slice(mid),signal)};
}

export function visitGeometryPairs(
  faces: Leaf[], strategy: GeometryStrategy, budget: number, eps: number,
  visit: (a: number,b: number) => void, signal?: AbortSignal,
) {
  let examined = 0, pruned = 0, candidatePairs = 0;
  function charge() {
    if (examined % 128 === 0) signal?.throwIfAborted();
    if (examined === budget) return false;
    examined++;
    return true;
  }
  const apart = (a: Bounds,b: Bounds) =>
    axes.some(k => a.hi[k]+eps < b.lo[k] || b.hi[k]+eps < a.lo[k]);
  function candidate(a: number,b: number) {
    candidatePairs++;
    visit(Math.min(a,b), Math.max(a,b));
  }
  function traverse(a: Node,b: Node): boolean {
    if (a === b && "id" in a) return true;
    if (!charge()) return false;
    if (a === b && "left" in a)
      return traverse(a.left,a.left) && traverse(a.left,a.right) && traverse(a.right,a.right);
    if (apart(a,b)) { pruned += a.count*b.count; return true; }
    if ("left" in a && a.count >= b.count)
      return traverse(a.left,b) && traverse(a.right,b);
    if ("left" in b) return traverse(a,b.left) && traverse(a,b.right);
    if ("id" in a) candidate(a.id,b.id);
    return true;
  }
  if (strategy === "bvh") {
    const root = build(faces.map(({lo,hi,id}) => ({lo,hi,id})),signal);
    traverse(root,root);
  } else {
    const order = [...faces].sort((a,b) => a.lo[0]-b.lo[0] || a.id-b.id);
    outer: for (let i=0; i<order.length; i++) {
      const a = order[i];
      for (let j=i+1; j<order.length; j++) {
        if (!charge()) break outer;
        const b = order[j];
        if (b.lo[0] > a.hi[0]+eps) { pruned += order.length-j; break; }
        if (apart(a,b)) pruned++;
        else candidate(a.id,b.id);
      }
    }
  }
  const totalPairs = faces.length*(faces.length-1)/2;
  const unvisitedPairs = totalPairs-pruned-candidatePairs;
  return {examined,visitedNodes:strategy === "bvh" ? examined : 0,pruned,candidatePairs,totalPairs,
    unvisitedPairs,complete:unvisitedPairs === 0};
}
