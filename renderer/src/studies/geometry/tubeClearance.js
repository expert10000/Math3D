import { sha256Checksum, structuralHash } from "@math3d/core";
import { BufferGeometry, BufferAttribute, Vector3 } from "three";
import { MeshBVH, ExtendedTriangle } from "three-mesh-bvh";

export function readObstacle(value) {
  const { id, x, y, z, gap } = value;
  if (
    typeof id !== "string" ||
    !id ||
    id.length > 200 ||
    ![x, y, z, gap].every((v) => Number.isFinite(v) && Math.abs(v) < 1e6) ||
    gap < 0 ||
    gap > 50
  )
    throw Error("Set a scene obstacle, finite coordinates and a required gap from 0 to 50 u.");
  const { extra = [], focus } = value;
  if (!Array.isArray(extra) || extra.length > 7) throw Error("Select at most eight obstacles.");
  const ids = new Set([id]);
  const checked = extra.map((row) => {
    if (
      !row ||
      typeof row.id !== "string" ||
      !row.id ||
      row.id.length > 200 ||
      ids.has(row.id) ||
      !Number.isFinite(row.gap) ||
      row.gap < 0 ||
      row.gap > 50
    )
      throw Error("Choose distinct obstacles with individual gaps from 0 to 50 u.");
    ids.add(row.id);
    return { id: row.id, gap: row.gap };
  });
  return {
    id,
    x,
    y,
    z,
    gap,
    ...(checked.length ? { extra: checked } : {}),
    ...(ids.has(focus) ? { focus } : {}),
  };
}
const cache = new WeakMap();
function indexOf(source) {
  if (cache.has(source)) return cache.get(source);
  const { positions, indices } = source.world();
  const count = indices?.length ?? positions.length / 3;
  if (
    !count ||
    count % 3 ||
    positions.length % 3 ||
    !positions.every(Number.isFinite) ||
    indices?.some((i) => !Number.isInteger(i) || i < 0 || 3 * i >= positions.length)
  )
    throw Error("The obstacle has invalid triangles.");
  if (count > 750000) throw Error("Choose a mesh with at most 250,000 triangles for interactive clearance.");
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(positions), 3));
  if (indices) geometry.setIndex(new BufferAttribute(Uint32Array.from(indices), 1));
  // Hash before BVH construction, which can reorder triangles in place.
  const revision = structuralHash({
    positions: sha256Checksum(new Uint8Array(geometry.getAttribute("position").array.buffer)),
    indices: indices ? sha256Checksum(new Uint8Array(geometry.getIndex().array.buffer)) : null,
    solid: !!source.inside,
  });
  const tree = new MeshBVH(geometry);
  const entry = { tree, revision };
  cache.set(source, entry);
  return entry;
}
// Distance to the filled convex outer section. A selected box is a solid.
// For arbitrary meshes only triangle surfaces are assumed, including open meshes.
export function sceneClearance({ path, profile }, obstacle, source, budget = 768) {
  if (!source || source.id !== obstacle.id)
    throw Error("The obstacle is unavailable. Show it or select another obstacle.");
  const { tree, revision } = indexOf(source),
    { gap, x, y, z } = obstacle;
  const origin = new Vector3(x, y, z),
    outer = profile.rings[0];
  const radius = Math.max(...outer.map((p) => Math.hypot(...p)));
  const values = new Map();
  function distance(s) {
    if (values.has(s)) return values.get(s);
    const f = path.frame(s),
      center = new Vector3(...f.origin).add(origin);
    const ring = outer.map((pt) => new Vector3(...f.point(pt)).add(origin));
    const faces = ring.slice(2).map((v, i) => new ExtendedTriangle(ring[0], ring[i + 1], v));
    let best = source.inside?.(ring[0]) ? 0 : Infinity;
    if (best)
      tree.shapecast({
        boundsTraverseOrder: (box) => box.distanceToPoint(center),
        intersectsBounds: (_box, _leaf, score) => score <= best + radius + 1e-7,
        intersectsTriangle: (tri) => {
          if (tri.getArea() === 0) return false;
          for (const face of faces) {
            best = Math.min(best, tri.distanceToTriangle(face));
            if (best === 0) return true;
          }
          return false;
        },
      });
    if (!Number.isFinite(best)) throw Error("No usable obstacle triangles.");
    values.set(s, best);
    return best;
  }
  // A section point travels at speed |1 + x/R| on a signed arc, 1 on a
  // line. Distance to a fixed closed set is 1-Lipschitz. This gives a
  // conservative interval lower bound even for a very thin obstacle.
  const speed = Math.max(
    path.speed ?? 1,
    1,
    ...[path.theta && path.radius, path.r2]
      .filter(Boolean)
      .flatMap((r) => outer.map(([a]) => Math.abs(1 + a / r))),
  );
  const samples = Array.from({ length: 41 }, (_, i) => distance((path.length * i) / 40));
  const tol = 1e-5;
  let first = null,
    unknown = false,
    lower = Infinity;
  function scan(a, b) {
    if (first !== null) return;
    const da = distance(a),
      db = distance(b);
    if (da <= gap + tol) {
      first = a;
      return;
    }
    const bound = Math.max(0, (da + db - speed * (b - a)) / 2);
    if (bound > gap + tol) {
      lower = Math.min(lower, bound);
      return;
    }
    if (speed * (b - a) < tol || values.size >= budget) {
      if (db <= gap + tol) {
        first = b;
        if (speed * (b - a) >= tol) unknown = true;
      } else if (bound <= gap) unknown = true;
      else lower = Math.min(lower, bound);
      return;
    }
    const m = (a + b) / 2;
    scan(a, m);
    scan(m, b);
  }
  const stops = [...new Set([...path.breaks, ...values.keys()])].sort((a, b) => a - b);
  for (let i = 1; i < stops.length; i++) scan(stops[i - 1], stops[i]);
  const status = unknown ? "unresolved" : first !== null ? "contact" : "clear";
  return {
    samples,
    revision,
    minimum: Math.min(...values.values()),
    lower: status === "clear" ? lower : 0,
    first,
    status,
    distance,
  };
}

// Keep the B36 placement and first obstacle in the same record so older
// checkpoints can be opened without changing the route or its measurements.
export function blockers(obstacle) {
  const { id, gap, extra = [] } = obstacle;
  return [{ id, gap }, ...extra];
}
export function checkObstacles(tube, settings, sources, budget) {
  const obstacle = readObstacle(settings);
  const checks = blockers(obstacle).map(({ id, gap }) => {
    const source = sources.find((s) => s.id === id);
    if (!source)
      throw Error("Obstacle " + id + " is unavailable. Show it or remove it to recheck the route.");
    const check = sceneClearance(tube, { ...obstacle, id, gap }, source, budget);
    return { ...check, id, gap, label: (source.label || id).slice(0, 160), solid: !!source.inside };
  });
  // Keep both a known hit and the unresolved flag. A different obstacle
  // could have violated its own threshold earlier in an unverified interval.
  const hits = checks
    .filter((c) => c.first !== null)
    .sort((a, b) => a.first - b.first || (a.id < b.id ? -1 : 1));
  const first = hits[0]?.first ?? null;
  const status = checks.some((c) => c.status === "unresolved")
    ? "unresolved"
    : hits.length
      ? "contact"
      : "clear";
  const min = (fn) => Math.min(...checks.map(fn));
  const selected = checks.find((c) => c.id === obstacle.focus) ?? hits[0];
  return {
    checks,
    status,
    first,
    ties: hits.filter((c) => c.first - first <= 1e-5).map((c) => c.id),
    highlight: selected?.id,
    marker: selected?.first ?? first,
    lower: min((c) => c.lower),
    reserve: min((c) => c.lower - c.gap),
    minimum: min((c) => c.minimum),
    distance: (s) => min((c) => c.distance(s)),
    samples: checks[0].samples.map((_, i) => min((c) => c.samples[i])),
  };
}

export function obstacleRevision(source) {
  return indexOf(source).revision;
}
