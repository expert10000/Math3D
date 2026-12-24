import { checkObstacles } from "./tubeClearance.js";
function minWall([outer, inner]) {
  // Each outer edge defines a support half-plane. The largest disk
  // around an interior point is limited by the nearest support line.
  return Math.min(
    ...outer.map(([x, y], i) => {
      const [u, v] = outer[(i + 1) % outer.length],
        dx = u - x,
        dy = v - y;
      return Math.min(...inner.map(([a, b]) => (dx * (b - y) - dy * (a - x)) / Math.hypot(dx, dy)));
    }),
  );
}

export function inspectTube({ path, profile }, settings, sources = []) {
  const { limit = 2.6, station = 0.5 } = settings;
  const { length, frame } = path,
    [outer] = profile.rings;
  const loops = (s) => profile.rings.map((loop) => loop.map(frame(s).point));
  const clearance = (s) => {
    const gap = limit + Math.min(...outer.map(frame(s).point).map((p) => p[0]));
    return Math.abs(gap) <= 32 * Number.EPSILON * Math.max(1, length, limit) ? 0 : gap;
  };
  const extent = Math.max(...outer.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) * 1.25;
  const plane = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => frame(station * length).point([extent * x, extent * y]));
  const distance = station * length,
    minimum = Math.min(...path.breaks.map(clearance));
  // Each vertex has the same sign of X velocity between consecutive
  // extrema, even when the second bend reverses the direction of travel.
  let first = null;
  const hit = path.breaks.findIndex((s) => clearance(s) <= 0);
  if (hit === 0) first = 0;
  else if (hit > 0) {
    let lo = path.breaks[hit - 1],
      hi = path.breaks[hit];
    for (let i = 0; i < 52; i++) {
      const mid = (lo + hi) / 2;
      if (clearance(mid) > 0) lo = mid;
      else hi = mid;
    }
    first = hi;
  }
  if (settings.obstacle) {
    const check = checkObstacles({ path, profile }, settings.obstacle, sources);
    const { samples, minimum, first, status, lower, checks, ties, highlight, marker, reserve } = check;
    return {
      checks: checks.map(({ distance: at, ...c }) => ({ ...c, here: at(distance) })),
      ties,
      highlight,
      reserve,
      length,
      outlet: path.outlet,
      connector: path.join,
      distance,
      area: profile.area,
      wall: minWall(profile.rings),
      minimum,
      first,
      status,
      lower,
      clearance: check.distance(distance),
      plane,
      loops: loops(distance),
      contact: marker === null ? [] : loops(marker),
      samples,
    };
  }
  return {
    length,
    outlet: path.outlet,
    connector: path.join,
    distance,
    area: profile.area,
    wall: minWall(profile.rings),
    limit,
    minimum,
    first,
    clearance: clearance(distance),
    plane,
    loops: loops(distance),
    contact: first === null ? [] : loops(first),
    samples: Array.from({ length: 41 }, (_, i) => clearance((i * length) / 40)),
  };
}

// Preview lines are deliberately separate from the bodies in the saved scene.
export function tubeGuides(report, pos) {
  const world = ([x, y, z]) => ({ x: x + pos.x, y: y + pos.y, z: z + pos.z });
  const group = (loops, color) => ({
    lines: loops.map((l) => [...l, l[0]].map(world)),
    color,
    widthPixels: 3,
  });
  const groups = [group([...report.loops, report.plane], 0xffbb29)];
  if (report.contact.length) groups.push(group(report.contact, 0xef4444));
  if (report.status) return groups;
  const ring = report.loops[0],
    left = ring.reduce((a, b) => (a[0] < b[0] ? a : b));
  groups.push({
    lines: [[world(left), world([-report.limit, left[1], left[2]])]],
    color: report.clearance > 0 ? 0x0284c7 : 0xef4444,
    widthPixels: 2,
  });
  return groups;
}
