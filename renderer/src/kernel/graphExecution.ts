import { structuralHash, type ScientificSourceGeneration } from "@math3d/core";
import type { MathBridge, Provider } from "@math3d/core/mathExecution";
import { executeMath, type Policy, type Inventory } from "./mathRuntime";
import { check, type Check } from "./mathVerification";
import { unavailable } from "./providerComparison";
import { graphValue } from "./graphValue";
import type { GraphIntent } from "./graphIntent";

export type Binding = {
  source: ScientificSourceGeneration;
  current: () => ScientificSourceGeneration | null;
};
export type GraphRow = {
  provider: string;
  version: string;
  elapsedMs: number;
  check: Check;
  jobId?: string;
  raw?: unknown;
  result?: ReturnType<typeof graphValue>;
  fallback?: string | null;
  imported?: boolean;
};
export type GraphReport = {
  intent: GraphIntent;
  source: ScientificSourceGeneration;
  rows: GraphRow[];
  policy: Policy;
};
export function isCurrent(
  source: Binding["source"],
  current: ReturnType<Binding["current"]>,
) {
  return !!current && structuralHash(source) === structuralHash(current);
}

export async function calculateGraph(
  intent: GraphIntent,
  binding: Binding,
  policy: Policy,
  inventory: Inventory,
  bridge: MathBridge | undefined,
  signal: AbortSignal,
  compare = false,
): Promise<GraphReport> {
  const { request } = intent;
  const run = async (selection: Policy): Promise<GraphRow[]> => {
    const response = await executeMath(
      request,
      selection,
      inventory,
      bridge,
      signal,
      binding,
    );
    return [
      response.primary,
      ...(response.comparison ? [response.comparison] : []),
    ].map((job) => {
      const raw = job.output.value;
      return {
        provider: job.backendId,
        version: job.backendVersion,
        elapsedMs: response.elapsedMs,
        jobId: job.jobId,
        raw,
        check: job.evidence.check,
        fallback: job === response.primary ? response.fallback : null,
        result:
          job.evidence.check.status === "proven"
            ? graphValue(intent, raw)
            : undefined,
      };
    });
  };
  async function pinned(provider: Provider): Promise<GraphRow[]> {
    const reason = unavailable(provider, request, policy, inventory);
    const base = {
      provider,
      version: inventory[provider]?.version ?? "",
      elapsedMs: 0,
    };
    if (reason)
      return [{ ...base, check: check("unavailable", provider, reason) }];
    const start = Date.now();
    try {
      return await run({ ...policy, provider, verify: false, fallback: false });
    } catch (e) {
      signal.throwIfAborted();
      return [
        {
          ...base,
          elapsedMs: Date.now() - start,
          check: check("inconclusive", provider, (e as Error).message),
        },
      ];
    }
  }
  const rows = compare
    ? (
        await Promise.all((["native", "sage", "wolfram"] as const).map(pinned))
      ).flat()
    : await run(policy);
  signal.throwIfAborted();
  if (!isCurrent(binding.source, binding.current()))
    throw Error("Graph source changed. Run again.");
  return { intent, source: binding.source, policy, rows };
}
