import { readClearance } from "./assembly.js";
import { readConnection } from "./spatialRoute.js";
import { routeEvidence, validateEvidence } from "./routeReview.js";
import { readTubeLinks } from "../../graph2d/tubeComparison";
import { readVariant } from "./tubeVariants.js";
import { readPath } from "./tubePath.js";
import { validate } from "./studyCatalog.js";
import { section } from "./studyProfile.js";
const near = (x, y) => Math.abs(x - y) <= 1e-6 * Math.max(1e-7, Math.abs(x), Math.abs(y));
export function checkpoint(name, r) {
  return {
    version: 1,
    name: name.trim(),
    input: structuredClone(r.input),
    volume: r.volume,
    area: r.area,
    count: r.bodies.length,
    ...(r.clearance ? { clearance: readClearance(r.input, r.clearance) } : {}),
    ...(r.inspection?.checks ? { review: routeEvidence(r.input, r.inspection) } : {}),
    ...(r.pair
      ? { pairMetrics: r.pair.map((v) => [v.volume, v.ideal, v.minimum, v.wall, v.radius, v.length]) }
      : {}),
    finding: r.finding,
  };
}
export function read(c) {
  try {
    if (
      !c ||
      typeof c.name !== "string" ||
      !c.name.trim() ||
      c.name.length > 48 ||
      c.version !== 1 ||
      !Number.isFinite(c.area) ||
      c.area <= 0 ||
      !(c.volume === null || (Number.isFinite(c.volume) && c.volume > 0)) ||
      !Number.isInteger(c.count) ||
      c.count < 1 ||
      c.count > 36 ||
      typeof c.finding !== "string" ||
      c.finding.length > 512
    )
      return null;
    validate(c.input);
    if (c.review !== undefined && !validateEvidence(c.input, c.review)) return null;
    const paired = c.input.variant !== undefined;
    if (paired && (!c.input.path || c.input.id !== "bend")) return null;
    const pairMetrics = paired && c.input.stage >= 3;
    if (
      pairMetrics &&
      (!Array.isArray(c.pairMetrics) ||
        c.pairMetrics.length !== 2 ||
        !c.pairMetrics.every((row) => Array.isArray(row) && row.length === 6 && row.every(Number.isFinite)))
    )
      return null;
    if (!pairMetrics && c.pairMetrics !== undefined) return null;
    const { id, sketch, stage, values, closed } = c.input;
    if (!closed) return null;
    section(sketch, ...(id === "bend" ? values : [1, 0.05]));
    return {
      version: 1,
      name: c.name.trim(),
      ...(c.review ? { review: structuredClone(c.review) } : {}),
      input: {
        id,
        stage,
        ...(id === "ports" ? readConnection(c.input) : {}),
        ...(paired && c.input.graphs ? { graphs: readTubeLinks(c.input.graphs) } : {}),
        ...(paired ? { variant: readVariant(c.input.variant) } : {}),
        ...(c.input.path ? { path: readPath(c.input.path) } : {}),
        values: [...values],
        closed: true,
        sketch: sketch.map(([x, y]) => [x, y]),
      },
      ...(pairMetrics ? { pairMetrics: c.pairMetrics.map((row) => [...row]) } : {}),
      ...(id === "ports" && stage >= 2 ? { clearance: readClearance(c.input, c.clearance) } : {}),
      count: c.count,
      volume: c.volume,
      area: c.area,
      finding: c.finding,
    };
  } catch {
    return null;
  }
}
export function loadProject(data) {
  const bank = Array.isArray(data?.bank) ? data.bank.slice(0, 24).map(read).filter(Boolean) : [];
  const outputs = [];
  if (Array.isArray(data?.outputs))
    for (const o of data.outputs.slice(0, 128)) {
      const record = read(o?.record);
      if (
        record &&
        record.input.stage === validate(record.input).steps.length &&
        Number.isFinite(o.edge) &&
        o.edge >= 0 &&
        Array.isArray(o.members) &&
        o.members.length === record.count &&
        o.members.every((x) => typeof x === "string" && x.length > 0 && x.length < 200) &&
        new Set(o.members).size === record.count
      )
        outputs.push({ record, edge: o.edge, members: o.members.slice() });
    }
  return { bank, outputs };
}
export function replay(record, edge, build) {
  const c = read(record);
  if (!c) throw Error("Unsupported checkpoint.");
  const r = build(c.input, edge);
  if (r.error) throw Error(r.error);
  if (c.review && c.review.digest !== routeEvidence(c.input, r.inspection)?.digest)
    throw Error("Stale route evidence. Recheck the route to preserve the saved result.");
  if (
    (c.pairMetrics &&
      !checkpoint(c.name, r).pairMetrics?.every((row, i) =>
        row.every((v, j) => near(v, c.pairMetrics[i][j])),
      )) ||
    r.bodies.length !== c.count ||
    r.finding !== c.finding ||
    !near(r.area, c.area) ||
    (r.volume === null || c.volume === null ? r.volume !== c.volume : !near(r.volume, c.volume))
  )
    throw Error("The rebuilt study disagrees with the saved measurements.");
  return r;
}
export function guard(output, objects, locked, deps, build) {
  const r = replay(output.record, output.edge, build);
  r.bodies.forEach((b, i) => {
    const id = output.members[i],
      o = objects.find((o) => o.id === id);
    if (!o || !o.visible || locked.has(id) || deps.some((d) => d.sourceObjectId === id || d.objectId === id))
      throw Error(
        "Show and unlock all result meshes and resolve dependent constructions before replacement.",
      );
    const a = o.mesh,
      m = b.mesh,
      t = o.transform;
    if (
      a.positions.length !== m.positions.length ||
      !a.positions.every((v, i) => near(v, m.positions[i])) ||
      a.indices?.length !== m.indices.length ||
      !a.indices.every((v, i) => v === m.indices[i]) ||
      ["x", "y", "z"].some(
        (k) => !near(t.position[k], b.position[k]) || t.scale[k] !== 1 || t.rotation[k] !== 0,
      )
    )
      throw Error("This study has moved or changed. Replay as copy to keep those edits.");
  });
}
