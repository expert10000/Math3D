/** Presentation routes and capabilities supported by the first declarative Journey format. */
export const JOURNEY_ROUTES = ["project.study", "surface.analysis", "mesh.review", "geometry.review",
  "project.comparison", "project.workbook"] as const;
export const JOURNEY_CAPABILITIES = ["project.study.read", "surface.curvature.compute",
  "mesh.review", "mesh.compare", "project.workbook.read"] as const;

export type JourneyRoute = typeof JOURNEY_ROUTES[number];
export type JourneyCapability = typeof JOURNEY_CAPABILITIES[number];
export type JourneyDecision = Readonly<{ kind: "automatic" } | { kind: "manual" | "approval"; prompt: string }>;
export type JourneyStep = Readonly<{
  id: string; label: string; route: JourneyRoute; requiredCapabilities: readonly JourneyCapability[];
  decision: JourneyDecision; flowRef?: string;
  subflow?: Readonly<{ title: string; steps: readonly JourneySubstep[] }>;
}>;
export type JourneySubstep = Readonly<{
  id: string; label: string; detail: string; route: JourneyRoute;
  requiredCapabilities: readonly JourneyCapability[]; decision: JourneyDecision; flowRef?: string;
}>;
export type JourneyDefinition = Readonly<{
  schemaVersion: 1; id: string; title: string; ariaLabel: string;
  flows: readonly Readonly<{ id: string; route: JourneyRoute; requiredCapabilities: readonly JourneyCapability[] }>[];
  steps: readonly JourneyStep[];
}>;

const localId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const record = (value: unknown, path: string): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${path} must be an object.`);
  return value as Record<string, unknown>;
};
const keys = (value: Record<string, unknown>, allowed: readonly string[], path: string) => {
  const extra = Object.keys(value).find(key => !allowed.includes(key));
  if (extra) throw new TypeError(`${path}.${extra} is not supported.`);
};
const id = (value: unknown, path: string): string => {
  if (typeof value !== "string" || !localId.test(value)) throw new TypeError(`${path} must be a stable local ID.`);
  return value;
};
const label = (value: unknown, path: string): string => {
  if (typeof value !== "string" || !value.trim() || value !== value.trim())
    throw new TypeError(`${path} must be nonempty trimmed text.`);
  return value;
};
const route = (value: unknown, path: string): JourneyRoute => {
  if (!JOURNEY_ROUTES.includes(value as JourneyRoute)) throw new TypeError(`${path} is not a registered route.`);
  return value as JourneyRoute;
};
const capabilities = (value: unknown, path: string): readonly JourneyCapability[] => {
  if (!Array.isArray(value)) throw new TypeError(`${path} must be an array.`);
  const seen = new Set<string>();
  return value.map((item, index) => {
    if (!JOURNEY_CAPABILITIES.includes(item) || seen.has(item))
      throw new TypeError(`${path}[${index}] is unknown or duplicated.`);
    seen.add(item);
    return item as JourneyCapability;
  });
};
const decision = (value: unknown, path: string): JourneyDecision => {
  const entry = record(value, path);
  if (entry.kind === "automatic") {
    keys(entry, ["kind"], path);
    return { kind: "automatic" };
  }
  if (entry.kind === "manual" || entry.kind === "approval") {
    keys(entry, ["kind", "prompt"], path);
    return { kind: entry.kind, prompt: label(entry.prompt, `${path}.prompt`) };
  }
  throw new TypeError(`${path}.kind is not a registered decision.`);
};
const unique = (items: readonly { id: string }[], path: string) => {
  if (new Set(items.map(item => item.id)).size !== items.length)
    throw new TypeError(`${path} contains duplicate IDs.`);
};

/** Reject unknown fields and dangling references before a definition reaches the UI. */
export function loadJourneyDefinition(input: unknown): JourneyDefinition {
  const source = typeof input === "string" ? JSON.parse(input) as unknown : input;
  const value = record(source, "Journey");
  keys(value, ["schemaVersion", "id", "title", "ariaLabel", "flows", "steps"], "Journey");
  if (value.schemaVersion !== 1) throw new TypeError("Unsupported Journey schema version.");
  const journeyId = id(value.id, "Journey.id");
  const title = label(value.title, "Journey.title");
  const ariaLabel = label(value.ariaLabel, "Journey.ariaLabel");
  if (!Array.isArray(value.flows)) throw new TypeError("Journey.flows must be an array.");
  const flows = value.flows.map((raw, index) => {
    const path = `Journey.flows[${index}]`, flow = record(raw, path);
    keys(flow, ["id", "route", "requiredCapabilities"], path);
    return { id: id(flow.id, `${path}.id`), route: route(flow.route, `${path}.route`),
      requiredCapabilities: capabilities(flow.requiredCapabilities, `${path}.requiredCapabilities`) };
  });
  unique(flows, "Journey.flows");
  const flowById = new Map(flows.map(flow => [flow.id, flow]));
  const parseStep = (raw: unknown, path: string, substep: boolean) => {
    const step = record(raw, path);
    keys(step, substep ? ["id", "label", "detail", "route", "requiredCapabilities", "decision", "flowRef"] :
      ["id", "label", "route", "requiredCapabilities", "decision", "flowRef", "subflow"], path);
    const stepRoute = route(step.route, `${path}.route`);
    const requiredCapabilities = capabilities(step.requiredCapabilities, `${path}.requiredCapabilities`);
    const flowRef = step.flowRef === undefined ? undefined : id(step.flowRef, `${path}.flowRef`);
    if (flowRef) {
      const flow = flowById.get(flowRef);
      if (!flow) throw new TypeError(`${path}.flowRef does not name a declared Flow.`);
      if (flow.route !== stepRoute || flow.requiredCapabilities.some(capability => !requiredCapabilities.includes(capability)))
        throw new TypeError(`${path}.flowRef has an incompatible route or capability.`);
    }
    return { id: id(step.id, `${path}.id`), label: label(step.label, `${path}.label`),
      route: stepRoute, requiredCapabilities, decision: decision(step.decision, `${path}.decision`),
      ...(flowRef ? { flowRef } : {}) };
  };
  if (!Array.isArray(value.steps) || value.steps.length === 0 || value.steps.length > 32)
    throw new TypeError("Journey.steps must contain 1 to 32 steps.");
  const steps = value.steps.map((raw, index) => {
    const path = `Journey.steps[${index}]`, base = parseStep(raw, path, false);
    const sourceStep = raw as Record<string, unknown>;
    if (sourceStep.subflow === undefined) return base;
    const subflow = record(sourceStep.subflow, `${path}.subflow`);
    keys(subflow, ["title", "steps"], `${path}.subflow`);
    if (!Array.isArray(subflow.steps) || !subflow.steps.length || subflow.steps.length > 32)
      throw new TypeError(`${path}.subflow.steps must contain 1 to 32 steps.`);
    const substeps = subflow.steps.map((item, subIndex) => {
      const detailPath = `${path}.subflow.steps[${subIndex}]`;
      return { ...parseStep(item, detailPath, true),
        detail: label((item as Record<string, unknown>).detail, `${detailPath}.detail`) };
    });
    unique(substeps, `${path}.subflow.steps`);
    return { ...base, subflow: { title: label(subflow.title, `${path}.subflow.title`), steps: substeps } };
  });
  unique(steps, "Journey.steps");
  return { schemaVersion: 1, id: journeyId, title, ariaLabel, flows, steps };
}

/** A headless caller cannot silently accept human decisions. */
export function headlessJourneyDecision(step: Pick<JourneyStep, "decision">): "continue" | "pause" | "fail" {
  return step.decision.kind === "automatic" ? "continue" :
    step.decision.kind === "manual" ? "pause" : "fail";
}
