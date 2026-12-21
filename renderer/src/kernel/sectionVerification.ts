import { sectionCheck } from "@math3d/core";
import type { MathBridge } from "@math3d/core/mathExecution";
import { executeMath, type Inventory, type Policy } from "./mathRuntime";
import { nativeOperation } from "./mathProviders";

export async function verifySection(
  r: number,
  h: number,
  policy: Policy,
  inventory: Inventory,
  bridge: MathBridge | undefined,
  signal: AbortSignal,
) {
  const request = sectionCheck(r, h),
    reference = String(nativeOperation(request));
  const rows = await Promise.all(
    (["sage", "wolfram"] as const).map(async (provider) => {
      try {
        const { primary } = await executeMath(
          request,
          { ...policy, provider, verify: false, fallback: false },
          inventory,
          bridge,
          signal,
        );
        signal.throwIfAborted();
        const value = String(primary.output.value);
        if (primary.backendId !== provider) throw Error("Provider changed");
        return {
          provider,
          version: inventory[provider]?.version,
          value,
          status: value === reference ? "match" : "mismatch",
          job: primary.jobId,
        };
      } catch (e) {
        signal.throwIfAborted();
        return { provider, status: "unverified", reason: String(e) };
      }
    }),
  );
  return { reference, rows, request };
}
