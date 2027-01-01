import { structuralHash } from "@math3d/core/documentIdentity";

export type Presentation = "guided" | "full" | "native" | "split";
type Quantity = "body:u" | "triangles:u" | "face-field:1/u" | "face-field:deg" |
  "samples:u" | "curve:t" | "function:x" | "probe:x" | "integral:x*y";
type Operation = {
  owner: "Geometry" | "Mesh" | "Graph" | "Curves" | "Surfaces";
  inputs: Record<string, Quantity>;
  outputs: Record<string, Quantity>;
};

// Only registered operations can execute. A connection names an earlier output,
// never a module path, expression or callback supplied by a saved project.
const operations = {
  "geometry.inspect": { owner: "Geometry", inputs: {}, outputs: { body: "body:u" } },
  "mesh.refine": { owner: "Mesh", inputs: { body: "body:u" }, outputs: { preview: "triangles:u" } },
  "mesh.analyze": { owner: "Mesh", inputs: { mesh: "triangles:u" },
    outputs: { curvature: "face-field:1/u", quality: "face-field:deg" } },
  "graph.curvature": { owner: "Graph", inputs: { values: "face-field:1/u" }, outputs: { profile: "samples:u" } },
  "curve.source": { owner: "Curves", inputs: {}, outputs: { spine: "curve:t" } },
  "surface.sweep": { owner: "Surfaces", inputs: { spine: "curve:t" }, outputs: { shell: "triangles:u" } },
  "graph.function": { owner: "Graph", inputs: {}, outputs: { model: "function:x" } },
  "graph.probe": { owner: "Graph", inputs: { model: "function:x" }, outputs: { point: "probe:x" } },
  "graph.integrate": { owner: "Graph", inputs: { model: "function:x" }, outputs: { integral: "integral:x*y" } },
} as const satisfies Record<string, Operation>;
export type Task = keyof typeof operations;
export type NativeStep = {
  [T in Task]: { id: string; task: T; label: string; inputs: { [K in keyof typeof operations[T]["inputs"]]: string } }
}[Task];

export function registerJourney<const S extends readonly NativeStep[]>(
  id: string, version: number, steps: S, available: readonly Task[],
) {
  const validId = (s: string) => /^[a-z][a-z0-9-]{0,47}$/.test(s);
  if (!validId(id) || !Number.isSafeInteger(version) || version < 1 || !steps.length || steps.length > 64)
    throw Error("Invalid Journey definition.");
  const ids = new Set<string>();
  const ports = new Map<string, Quantity>();
  for (const step of steps) {
    if (!validId(step.id) || ids.has(step.id)) throw Error("Invalid or duplicate step " + step.id);
    ids.add(step.id);
    if (!Object.hasOwn(operations, step.task) || !available.includes(step.task))
      throw Error(step.id + " requires " + step.task);
    const task: Operation = operations[step.task];
    for (const key of Object.keys(step.inputs)) {
      if (!Object.hasOwn(task.inputs, key)) throw Error(step.id + "." + key + " is unknown");
    }
    for (const [key, unit] of Object.entries(task.inputs)) {
      const edge = (step.inputs as Record<string, string>)[key];
      if (ports.get(edge) !== unit) throw Error(step.id + "." + key + " requires an earlier " + unit);
    }
    for (const [key, unit] of Object.entries(task.outputs)) ports.set(step.id + "." + key, unit);
  }
  const digest = structuralHash({ id, version, steps, contracts: steps.map(s => operations[s.task]) });
  for (const step of steps) {
    Object.freeze(step.inputs);
    Object.freeze(step);
  }
  return Object.freeze({ id, version, steps: Object.freeze(steps), digest });
}

export const refinementJourney = registerJourney("body-analysis", 1, [
  { id: "geometry", label: "Geometry", task: "geometry.inspect", inputs: {} },
  { id: "mesh", label: "Mesh", task: "mesh.refine", inputs: { body: "geometry.body" } },
  { id: "analysis", label: "Analysis", task: "mesh.analyze", inputs: { mesh: "mesh.preview" } },
], ["geometry.inspect", "mesh.refine", "mesh.analyze"]);

export type Stage = typeof refinementJourney.steps[number]["id"];
export type Visits = { path: Stage[]; cursor: number };
export const startVisits = (step: Stage): Visits => ({ path: [step], cursor: 0 });

export function visit(history: Visits, step: Stage, direction?: -1 | 1): Visits {
  const { path, cursor } = history;
  if (direction) {
    if (path[cursor + direction] !== step) throw Error("No matching visit.");
    return { path, cursor: cursor + direction };
  }
  if (path[cursor] === step) return history;
  const next = [...path.slice(0, cursor + 1), step].slice(-32);
  return { path: next, cursor: next.length - 1 };
}

export function readVisits(value: Visits, step: Stage): Visits {
  if (!Array.isArray(value?.path) || !Number.isInteger(value.cursor) || value.path.length > 32 ||
      value.path[value.cursor] !== step || value.path.some(id => !refinementJourney.steps.some(s => s.id === id)))
    throw Error("Invalid Journey visits.");
  return { path: [...value.path], cursor: value.cursor };
}
