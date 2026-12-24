import { Vector3 } from "three";
import { anchor, direction, readPort } from "./ports.js";
import { loft } from "./studyMeshes.js";
import { regular, section } from "./studyProfile.js";

export function readConnection(input) {
  const { ports, waypoint, station } = input;
  if (!Array.isArray(ports) || ports.length !== 2 || !ports[0] || !ports[1])
    throw Error("Pick an inlet and outlet to continue.");
  const pair = ports.map(readPort);
  if (new Vector3(...pair[0].center).distanceTo(new Vector3(...pair[1].center)) < 1e-6)
    throw Error("Pick distinct ports.");
  if (
    !Number.isFinite(station) ||
    station < 0 ||
    station > 1 ||
    !(
      waypoint === null ||
      (Array.isArray(waypoint) &&
        waypoint.length === 3 &&
        waypoint.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6))
    )
  )
    throw Error("Set three finite waypoint coordinates and a station on the route.");
  const { obstacle } = input;
  if (
    obstacle !== undefined &&
    (typeof obstacle !== "string" ||
      !obstacle ||
      obstacle.length > 200 ||
      pair.some((p) => p.id === obstacle))
  )
    throw Error("Choose a separate obstacle.");
  return { ...(obstacle ? { obstacle } : {}), ports: pair, waypoint: waypoint?.slice() ?? null, station };
}
export function controls({ ports, values, waypoint }) {
  const ends = ports.map(anchor);
  const leads = ends.map((a, i) => a.clone().addScaledVector(direction(ports[i]), values[3]));
  const mid = waypoint ? new Vector3(...waypoint) : leads[0].clone().lerp(leads[1], 0.5);
  return [ends[0], leads[0], mid, leads[1], ends[1]];
}
const perpendicular = (t) =>
  new Vector3(Math.abs(t.x) < 0.8 ? 1 : 0, Math.abs(t.x) < 0.8 ? 0 : 1, 0).cross(t).normalize();
// Trim both legs of every corner, then transport the section basis by the
// same rotation that takes the incoming tangent to the outgoing tangent.
export function fillet(points, R, r) {
  if (!(R > r && r > 0)) throw Error("Bend radius must exceed tube radius.");
  const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]));
  if (lengths.some((l) => !(l > 1e-6))) throw Error("Separate the waypoint and tangent ends.");
  const tangents = points.slice(1).map((p, i) => p.clone().sub(points[i]).normalize());
  const bends = tangents.slice(1).map((out, i) => {
    const t = tangents[i],
      angle = t.angleTo(out);
    if (angle > Math.PI - 1e-6) throw Error("A bend cannot double back. Change the lead or waypoint.");
    if (angle < 1e-7) return null;
    return { axis: t.clone().cross(out).normalize(), angle, trim: R * Math.tan(angle / 2) };
  });
  const breaks = [0],
    stations = [0],
    pieces = [];
  let u = perpendicular(tangents[0]),
    length = 0;
  function add(len, n, sample) {
    pieces.push({ start: length, end: length + len, sample });
    for (let k = 1; k <= n; k++) stations.push(length + len * (k / n));
    length += len;
    breaks.push(length);
  }
  for (let i = 0; i < lengths.length; i++) {
    const before = bends[i - 1]?.trim ?? 0,
      turn = bends[i],
      len = lengths[i] - before - (turn?.trim ?? 0);
    if (len < 1e-6) throw Error("Bends overlap. Reduce the radius or move the waypoint.");
    const t = tangents[i],
      basis = u,
      start = points[i].clone().addScaledVector(t, before);
    add(len, 1, (s) => [start.clone().addScaledVector(t, s), t, basis]);
    if (turn) {
      const { axis, angle } = turn,
        a = start.clone().addScaledVector(t, len),
        side = axis.clone().cross(t);
      add(R * angle, Math.max(2, Math.ceil((angle * 18) / Math.PI)), (s) => {
        const w = s / R;
        return [
          a
            .clone()
            .addScaledVector(t, R * Math.sin(w))
            .addScaledVector(side, R * (1 - Math.cos(w))),
          t.clone().applyAxisAngle(axis, w),
          basis.clone().applyAxisAngle(axis, w),
        ];
      });
      u = basis.clone().applyAxisAngle(axis, angle);
    }
  }
  function frame(s) {
    const p = pieces.find((p) => s <= p.end) ?? pieces.at(-1);
    const [o, t, u] = p.sample(Math.min(length, Math.max(0, s)) - p.start),
      v = t.clone().cross(u);
    return {
      origin: o.toArray(),
      tangent: t.toArray(),
      u: u.toArray(),
      v: v.toArray(),
      point: ([x, y]) => o.clone().addScaledVector(u, x).addScaledVector(v, y).toArray(),
    };
  }
  return { length, stations, breaks, frame, bends: bends.filter(Boolean), speed: 1 + r / R };
}
function lines(arrays, color) {
  return { color, widthPixels: 3, lines: arrays.map((row) => row.map(([x, y, z]) => ({ x, y, z }))) };
}
export function portGuides(ports) {
  return ports.flatMap((p, i) => {
    if (!p || !Number.isFinite(p.offset)) return [];
    const n = direction(p),
      a = anchor(p).addScaledVector(n, 0.28),
      base = a.clone().addScaledVector(n, -0.08),
      u = perpendicular(n);
    return [
      lines(
        [
          [p.center, a.toArray()],
          [
            base.clone().addScaledVector(u, 0.045).toArray(),
            a.toArray(),
            base.addScaledVector(u, -0.045).toArray(),
          ],
        ],
        i ? 0xff8222 : 0x00b2c5,
      ),
    ];
  });
}
export function spatialTube(input) {
  const [r, w, R] = input.values;
  const path = fillet(controls(input), R, r),
    profile = section(regular(12), r, w);
  const frames = path.stations.map(path.frame);
  const [outer, inner] = profile.rings.map((loop) => frames.map((f) => loop.map(f.point)));
  const mesh = loft([...outer, ...inner.reverse()], "Port connection", false, true);
  const station = path.frame(input.station * path.length);
  const guides = [
    ...portGuides(input.ports),
    lines([frames.map((f) => f.origin)], 0x076fa1),
    lines(
      profile.rings.map((loop) => [...loop, loop[0]].map(station.point)),
      0xffcc00,
    ),
  ];
  return { mesh, profile, path, station, guides };
}
