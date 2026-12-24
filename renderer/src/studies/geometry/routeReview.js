import { structuralHash } from "@math3d/core";
import { blockers, obstacleRevision } from "./tubeClearance.js";
import { readPath, tubePath } from "./tubePath.js";
import { ports } from "./tubeRouting.js";

const method = "math3d.route-review/v1";
const signature = (input, data) =>
  structuralHash({ path: readPath(input.path), sketch: input.sketch, values: input.values, data });
export function routeEvidence(input, r) {
  if (!r?.checks) return undefined;
  const data = {
    method,
    length: r.length,
    wall: r.wall,
    area: r.area,
    status: r.status,
    checks: r.checks.map(({ id, label, revision, solid, gap, status, first, minimum, lower, samples }) => ({
      id,
      label,
      revision,
      solid,
      gap,
      status,
      first,
      minimum,
      lower,
      samples: [...samples],
    })),
  };
  return { ...data, digest: signature(input, data) };
}
export function validateEvidence(input, review) {
  if (!review || input.id !== "bend" || input.stage < 2 || !input.path?.obstacle) return false;
  const { digest, ...data } = review,
    items = blockers(input.path.obstacle);
  const valid = (value) => Number.isFinite(value) && value >= 0;
  const status = (s) => ["clear", "unresolved", "contact"].includes(s);
  return (
    data.method === method &&
    status(data.status) &&
    [data.length, data.wall, data.area].every(valid) &&
    Array.isArray(data.checks) &&
    data.checks.length === items.length &&
    data.checks.every(
      (c, i) =>
        c.id === items[i].id &&
        c.gap === items[i].gap &&
        typeof c.label === "string" &&
        c.label.length <= 160 &&
        typeof c.solid === "boolean" &&
        typeof c.revision === "string" &&
        /^sha256:[a-f0-9]{64}$/.test(c.revision) &&
        status(c.status) &&
        valid(c.minimum) &&
        valid(c.lower) &&
        (c.first === null || (valid(c.first) && c.first <= data.length)) &&
        Array.isArray(c.samples) &&
        c.samples.length === 41 &&
        c.samples.every(valid),
    ) &&
    signature(input, data) === digest
  );
}
export function changedSources(review, sources) {
  return review.checks.filter((row) => {
    const source = sources.find((o) => o.id === row.id);
    try {
      return !source || obstacleRevision(source) !== row.revision;
    } catch {
      return true;
    }
  });
}
export function routeDimensions(input) {
  const p = tubePath(input.path, input.values[3]),
    ends = ports(input);
  return {
    inlet: p.inlet,
    radius: p.radius,
    angle: input.values[3],
    connector: p.join,
    secondRadius: Math.abs(p.r2),
    secondTurn: input.path.second?.turn ?? 0,
    outlet: p.outlet,
    start: ends.slice(0, 3),
    end: ends.slice(6, 9),
  };
}
const text = (value) =>
  '"' + (/^[\s]*[=+@-]/.test(value) ? "'" : "") + value.replace(/[\r\n]/g, " ").replaceAll('"', '""') + '"';
export function stationCsv(review) {
  const rows = [
    "obstacle_id,label,revision,model,station_fraction,distance_u,gap_u,required_u,spare_u,status,bound_u,first_threshold_u",
  ];
  for (const c of review.checks)
    c.samples.forEach((v, i) =>
      rows.push(
        [
          text(c.id),
          text(c.label),
          c.revision,
          c.solid ? "solid box" : "triangle surface",
          i / 40,
          (review.length * i) / 40,
          v,
          c.gap,
          v - c.gap,
          c.status,
          c.status === "clear" ? c.lower : "",
          c.first ?? "",
        ].join(","),
      ),
    );
  return rows.join("\r\n") + "\r\n";
}
export const assumptions =
  "Planar ideal sweep of the filled outer profile. Solid boxes include their interior. Other meshes are surfaces. Adaptive bound with 0.00001 u contact tolerance and 768 evaluations per obstacle. The 41 plotted samples alone cannot prove clearance.";
