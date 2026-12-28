import { validate } from "./studyCatalog.js";
import { readPath } from "./tubePath.js";
import { section } from "./studyProfile.js";

export const linkKeys = ["profile", "wall", "radius"];
export function retainTube(input) {
  const { values, path, sketch } = input;
  return {
    ...input,
    variant: {
      values: [...values],
      path: readPath(path),
      sketch: sketch.map(([x, y]) => [x, y]),
      links: ["profile"],
    },
  };
}
export function readVariant(v) {
  if (
    !Array.isArray(v.links) ||
    v.links.some((k) => !linkKeys.includes(k)) ||
    new Set(v.links).size !== v.links.length
  )
    throw Error("Invalid variant links.");
  validate({ id: "bend", values: v.values, stage: 4 });
  section(v.sketch, ...v.values);
  return {
    values: [...v.values],
    path: readPath(v.path),
    sketch: v.sketch.map(([x, y]) => [x, y]),
    links: [...v.links],
  };
}
// A is a value snapshot. B drives only the dimensions explicitly linked to A.
// Both tubes are checked against the same plane at the same relative station.
export function resolveA(input) {
  const a = readVariant(input.variant);
  if (a.links.includes("profile")) a.values[0] = input.values[0];
  if (a.links.includes("wall")) a.values[1] = input.values[1];
  if (a.links.includes("radius")) a.path.radius = input.path.radius;
  return {
    id: "bend",
    stage: input.stage,
    closed: true,
    values: a.values,
    sketch: a.sketch,
    path: {
      ...a.path,
      obstacle: input.path.obstacle,
      limit: input.path.limit ?? 2.6,
      station: input.path.station ?? 0.5,
    },
  };
}
export function setLink(input, key, checked) {
  const v = readVariant(input.variant);
  if (checked) v.links = [...new Set([...v.links, key])];
  else {
    // Unlink at the current value without jumping back to the initial snapshot.
    const { values, path } = resolveA(input);
    // A blank number field is a recoverable editor state. Never copy it
    // into the retained snapshot, which has no editable fields of its own.
    try {
      readVariant({ ...v, values, path });
      v.values = values;
      v.path = path;
    } catch {
      /* release the link at the saved value */
    }
    v.links = v.links.filter((k) => k !== key);
  }
  return { ...input, variant: v };
}
export function variantReport(plan) {
  const { inspection: r, input } = plan;
  return {
    radius: input.path.radius,
    profile: input.values[0],
    wall: r.wall,
    angle: input.values[3],
    length: r.length,
    volume: plan.volume,
    ideal: r.area * r.length,
    minimum: r.minimum,
    status: r.status,
    clearances: r.samples,
    clearanceEvidence: {
      kind: r.status ? "obstacles" : "plane",
      status: r.status ?? (r.first === null ? "clear" : "contact"),
      firstKnownContact: r.first,
      lower: r.status ? (r.status === "clear" ? r.lower : null) : r.minimum,
      obstacles: (r.checks ?? []).map(({ id, revision, gap }) => ({ id, revision, gap })),
      samples: r.samples.map((gap, i) => [r.length * i / (r.samples.length - 1), gap]),
    },
  };
}
export function combineVariants(a, b, input) {
  const pair = [variantReport(a), variantReport(b)];
  const mid = (key) => (a.center[key] + b.center[key]) / 2;
  const center = { x: mid("x"), y: mid("y"), z: mid("z") };
  const radius =
    Math.hypot(...["x", "y", "z"].map((k) => a.center[k] - center[k])) + Math.max(a.radius, b.radius);
  const finding = pair
    .map(
      (v, i) =>
        (i ? "B" : "A") +
        " · V " +
        Number(v.volume.toPrecision(6)) +
        (v.status ? " u³ · " + v.status + " · sampled gap " : " u³ · gap ") +
        Number(v.minimum.toPrecision(6)) +
        " u",
    )
    .join("  /  ");
  return {
    ...b,
    input,
    center,
    radius,
    pair,
    finding,
    description: finding,
    guides: [...b.guides, ...a.guides],
    bodies: [
      { ...b.bodies[0], variant: "B" },
      { ...a.bodies[0], color: 0xc1571b, variant: "A" },
    ],
  };
}
