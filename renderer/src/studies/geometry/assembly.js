import { Vector3 } from "three";
import { refresh } from "./ports.js";
import { obstacleRevision, sceneClearance } from "./tubeClearance.js";

export function translate(object, move) {
  if (!move || move.id !== object.id) return object;
  const { transform } = object,
    position = { ...transform.position };
  ["x", "y", "z"].forEach((key, i) => (position[key] += move.delta[i]));
  return { ...object, transform: { ...transform, position } };
}
export function translatedSources(sources, move) {
  if (!move) return sources;
  const d = new Vector3(...move.delta);
  return sources.map((o) =>
    o.id !== move.id
      ? o
      : {
          ...o,
          world() {
            // Apply the preview transform before Float32 rounding, exactly as on commit.
            if (o.movedWorld) return o.movedWorld(move.delta);
            const m = o.world();
            return { ...m, positions: m.positions.map((x, i) => x + move.delta[i % 3]) };
          },
          inside: o.inside ? (q) => o.inside(q.clone().sub(d)) : undefined,
        },
  );
}
export function references(input) {
  return [...new Set([...input.ports.map((p) => p.id), ...(input.obstacle ? [input.obstacle] : [])])];
}
export function comparePorts(input, sources) {
  const changes = [];
  const ports = input.ports.map((p, i) => {
    const next = refresh(p, sources);
    if (["center", "normal"].some((k) => p[k].some((x, j) => Math.abs(x - next[k][j]) > 1e-6)))
      changes.push(i ? "Outlet moved" : "Inlet moved");
    return next;
  });
  return { ports, changes };
}
export function assess(record, sources) {
  try {
    const { changes, ports } = comparePorts(record.input, sources);
    for (const check of record.clearance ?? []) {
      const src = sources.find((s) => s.id === check.id);
      if (!src) changes.push("Obstacle unavailable");
      else if (obstacleRevision(src) !== check.revision)
        changes.push((src.label || src.id) + " clearance changed");
    }
    return { changes, ports };
  } catch (e) {
    return { error: e.message };
  }
}
export function inspectConnection(input, result, sources) {
  if (result.error || input.stage === 0) return result;
  try {
    if (comparePorts(input, sources).changes.length)
      throw Error("Port moved. Return to Ports and pick it again.");
    if (input.stage < 2) return result;
    const clearance = references(input).map((id) => {
      const src = sources.find((s) => s.id === id);
      const { samples, minimum, status, revision } = sceneClearance(
        result.route,
        { id, gap: 0, x: 0, y: 0, z: 0 },
        src,
      );
      return { id, samples, minimum, status, revision };
    });
    return { ...result, clearance };
  } catch (e) {
    return { error: e.message, guides: result.guides };
  }
}
export function readClearance(input, rows) {
  const ids = references(input);
  if (!Array.isArray(rows) || rows.length !== ids.length) throw Error("Missing clearance checks.");
  return rows.map(({ id, samples, minimum, status, revision }, i) => {
    if (
      id !== ids[i] ||
      !Array.isArray(samples) ||
      samples.length !== 41 ||
      ![...samples, minimum].every((x) => Number.isFinite(x) && x >= 0) ||
      minimum > Math.min(...samples) + 1e-8 ||
      !["clear", "unresolved", "contact"].includes(status) ||
      typeof revision !== "string" ||
      !revision ||
      revision.length > 128
    )
      throw Error("Invalid clearance evidence.");
    return { id, samples: [...samples], minimum, status, revision };
  });
}
