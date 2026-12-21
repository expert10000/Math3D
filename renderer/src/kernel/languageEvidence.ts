import { observed } from "./languageProfile.generated";
import {
  commandRegistry,
  createLanguageSession,
  parseLanguage,
  lowerLanguage,
  planLanguage,
} from "@math3d/core";
import { languageFixtures } from "@math3d/core/languageFixtures";
import { extendedFixtures } from "@math3d/core/languageExtendedFixtures";
import { operationCoverage } from "./operationCoverage";
import type { Run } from "./providerComparison";

export const fixtureCatalog = languageFixtures.map((f) => {
  const descriptor = commandRegistry.find((c) => c.head === f.head);
  if (!descriptor) throw Error("Missing command " + f.head);
  const [owner, signature, input, cli, browser] = observed[f.id] ?? [];
  const baseline =
    owner === descriptor.id && signature === f.signature && input === f.input ? { cli, browser } : null;
  return { ...f, descriptor, baseline };
});

export const runtimeCatalog = extendedFixtures.map(([id, input, expected]) => {
  const head = input.split("[")[0];
  const descriptor = commandRegistry.find((c) => c.head === head);
  if (!descriptor) throw Error("Missing runtime command " + head);
  return {
    id,
    input,
    expected,
    descriptor,
    signature: descriptor.syntax,
    profile: "Native runtime 1",
    baseline: null,
  };
});
export const inspectableCatalog = [...fixtureCatalog, ...runtimeCatalog];

export function routeEvidence(run: Run) {
  return {
    requested: run.policy.provider,
    actual: run.primary.backendId,
    version: run.primary.backendVersion,
    attempts: run.primary.attempts,
    exclusions: run.plan.candidates,
    check: run.primary.evidence.check,
    job: run.primary.jobId,
  };
}

/** Run only a checked-in fixture in an isolated session. No document commit or provider fallback. */
export function inspectFixture(id: string) {
  const fixture = inspectableCatalog.find((f) => f.id === id);
  if (!fixture) throw Error("Unknown fixture");
  const { input, descriptor: d } = fixture;
  const plan = planLanguage(input, { domain: "real" });
  const tree = parseLanguage(input).root;
  const body = tree.args[0];
  const expression = body.text === "D" ? body.args[0] : body;
  let lowered: unknown;
  try {
    lowered = lowerLanguage(input.slice(expression.span.start, expression.span.end));
  } catch {
    lowered = "No portable mathematical AST for this form";
  }
  const coverage = operationCoverage().scientific.find((row) => row.descriptor === d.operation);
  const external = planLanguage(input, {
    domain: "real",
    provider: "sage",
    allowExternal: true,
    available: { sage: true },
  });
  const facts = {
    id,
    source: input,
    signature: fixture.signature,
    descriptor: d.id,
    handlerVersion: d.version,
    operation: d.operation,
    coverage,
    tree,
    lowered,
    assumptions: d.domain,
    precision: d.exactness,
    effect: plan.steps,
    checks: plan.diagnostics,
    routes: plan.routes,
    eligiblePayload: external.payload,
    reference: fixture.expected,
    requested: plan.selected,
    sourceHash: plan.hash,
  };
  if (plan.status !== "ready") return { ...facts, status: plan.status, actual: null };
  try {
    const handlers: string[] = [];
    const result = createLanguageSession().run(input, { onDispatch: (name) => handlers.push(name) });
    const value = result.value;
    const shape =
      value && typeof value === "object" && "kind" in value
        ? value.kind
        : Array.isArray(value)
          ? "array"
          : typeof value;
    return { ...facts, status: "executed", actual: "native", handlers, shape, result };
  } catch (e) {
    return { ...facts, status: "failed", actual: "native", reason: String(e) };
  }
}
