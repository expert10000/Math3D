import { inspectShell, type MeshInput } from "./closedMesh";
import type { GeometryComponent, Triangle } from "./meshGeometry";
import { OrientationFilter } from "./meshGeometryPredicates";
import type { SectionVector as V } from "./obliqueSection";

export const probeMethod = "component-ray-parity/1" as const;
export type ComponentRelation = {
  id: string;
  source: number;
  target: number;
  status: "inside" | "outside" | "ambiguous";
  reason: string;
  probe: V | null;
  intersections: number | null;
};

function shellReady(mesh: MeshInput, c: GeometryComponent, faces: number[], signal?: AbortSignal) {
  if (c.orientation === "unresolved") return false;
  // Check vertex links and duplicate faces as well as edge incidence. Compact
  // each component so many disconnected shells don't copy the entire mesh.
  const positions: number[] = [], indices: number[] = [], local = new Map<number,number>();
  for (const id of faces) for (const i of mesh.indices.slice(3*id,3*id+3)) {
    if (!local.has(i)) {
      local.set(i,local.size);
      positions.push(...mesh.positions.slice(3*i,3*i+3));
    }
    indices.push(local.get(i)!);
  }
  // An inward but consistent orientation doesn't change odd/even parity.
  const shell = inspectShell({positions,indices},signal);
  return shell.signed !== null && shell.pinched.length === 0;
}

// A finite oblique segment exits the bounding box in +x. Count only strict
// interior face hits. A grazing edge, coplanar ray or uncertain side never
// contributes a guessed parity.
function rayHit(a: V, b: V, t: Triangle, f: OrientationFilter) {
  const edges = t.map((x,i) => f.plane(a,b,x,t[(i+1)%3]));
  if (edges.includes(1) && edges.includes(-1)) return false;
  const start = f.plane(...t,a), end = f.plane(...t,b);
  if (start && start === end) return false;
  if (!start || !end || edges.includes(null) || edges.includes(0)) return null;
  return true;
}

export function componentProbes(
  mesh: MeshInput, triangles: Triangle[], components: GeometryComponent[], ids: number[],
  conflicts: Set<number>, complete: boolean, enabled: boolean, filter: OrientationFilter,
  limit: number, signal?: AbortSignal,
) {
  const relations: ComponentRelation[] = [];
  let probeTests = 0;
  if (!enabled || components.length < 2) return {relations,relationsTruncated:false,probeTests};
  const groups = components.map(() => [] as number[]);
  ids.forEach((c,i) => groups[c].push(i));
  const ready = components.map(c => complete && shellReady(mesh,c,groups[c.id],signal));
  for (const {id:source} of components) for (const {id:target} of components) {
    if (source === target) continue;
    if (relations.length === limit) return {relations,relationsTruncated:true,probeTests};
    signal?.throwIfAborted();
    const row: ComponentRelation = {id:source+">"+target,source,target,status:"ambiguous",
      reason:"",probe:null,intersections:null};
    relations.push(row);
    if (!complete) { row.reason = "incomplete pair search"; continue; }
    if (!ready[source] || !ready[target]) { row.reason = "invalid or unresolved shell"; continue; }
    if (conflicts.has(source) || conflicts.has(target)) {
      row.reason = "intersection, contact or unresolved pair";
      continue;
    }
    const a = triangles[groups[source][0]][0];
    const b = [2,0.53125,0.2890625].map((v,i) => a[i]+v*filter.scale) as V;
    row.probe = a;
    let hits = 0;
    for (const face of groups[target]) {
      if (probeTests >= 500000) { row.reason = "probe budget exhausted"; break; }
      if (probeTests++ % 128 === 0) signal?.throwIfAborted();
      const hit = rayHit(a,b,triangles[face],filter);
      if (hit === null) { row.reason = "grazing or uncertain ray"; break; }
      if (hit) hits++;
    }
    if (!row.reason) {
      row.intersections = hits;
      row.status = hits % 2 ? "inside" : "outside";
      row.reason = "candidate from strict ray parity";
    }
  }
  return {relations,relationsTruncated:false,probeTests};
}
