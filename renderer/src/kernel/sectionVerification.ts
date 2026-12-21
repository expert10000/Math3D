import { sectionCheck, sectionConvergence, structuralHash } from "@math3d/core";
import type { MathBridge } from "@math3d/core/mathExecution";
import { executeMath, type Inventory, type Policy } from "./mathRuntime";
import { nativeOperation } from "./mathProviders";

export function radiusComparison(
  R: number,
  expected: number[],
  roots: string[],
) {
  const actual = roots
    .map((s) => {
      const [n, d = "1"] = s.split("/");
      return R + Number(n) / Number(d);
    })
    .sort((a, b) => a - b);
  return expected.map((v, i) => ({
    quantity: "radius " + (i + 1),
    expected: v,
    observed: actual[i] ?? null,
    status: !actual.length
      ? "unverified"
      : actual.length === expected.length && Math.abs(v - actual[i]) <= 1e-10
        ? "match"
        : "mismatch",
  }));
}

type SectionVerificationRow = {
  provider: "sage" | "wolfram";
  version: string;
  quantity: "discriminant";
  precision: "exact rational";
  domain: "real";
  radii: ReturnType<typeof radiusComparison>;
} & (
  | {
      status: "match" | "mismatch";
      value: string;
      job: string;
      radiusJob?: string;
      reason?: string;
    }
  | {
      status: "unverified";
      reason: string;
      value?: never;
      job?: never;
      radiusJob?: never;
    }
);

export async function verifySection(
  r: number,
  h: number,
  policy: Policy,
  inventory: Inventory,
  bridge: MathBridge | undefined,
  signal: AbortSignal,
  R?: number,
) {
  const request = sectionCheck(r, h),
    reference = String(nativeOperation(request));
  const check = R === undefined ? null : sectionConvergence(R, r, h, signal);
  const polynomial = {
    method: "rationalRoots" as const,
    domain: "real" as const,
    rows: [
      [
        reference === "0"
          ? "0"
          : reference.startsWith("-")
            ? reference.slice(1)
            : "-" + reference,
        "0",
        "1",
      ],
    ],
  };
  const rows = await Promise.all(
    (["sage", "wolfram"] as const).map(async (provider): Promise<SectionVerificationRow> => {
      const pinned = { ...policy, provider, verify: false, fallback: false };
      const unavailable = radiusComparison(
        R ?? 0,
        check?.exact.radii ?? [],
        [],
      );
      const base = {
        provider,
        version: inventory[provider]?.version ?? "unknown",
        quantity: "discriminant",
        precision: "exact rational",
        domain: "real",
      } as const;
      try {
        const { primary } = await executeMath(
          request,
          pinned,
          inventory,
          bridge,
          signal,
        );
        signal.throwIfAborted();
        const value = String(primary.output.value);
        if (primary.backendId !== provider) throw Error("Provider changed");
        const result = {
          ...base,
          value,
          status: value === reference ? "match" : "mismatch",
          job: primary.jobId,
        } as const;
        if (!check || !check.exact.radii.length)
          return { ...result, radii: [] };
        try {
          const { primary: offset } = await executeMath(
            polynomial,
            pinned,
            inventory,
            bridge,
            signal,
          );
          signal.throwIfAborted();
          if (
            offset.backendId !== provider ||
            !Array.isArray(offset.output.value)
          )
            throw Error("Invalid roots response");
          const roots = offset.output.value as string[];
          return {
            ...result,
            radiusJob: offset.jobId,
            radii: radiusComparison(R!, check.exact.radii, roots),
            reason: roots.length ? "" : "No rational offsets returned",
          };
        } catch (e) {
          signal.throwIfAborted();
          return { ...result, radii: unavailable, reason: String(e) };
        }
      } catch (e) {
        signal.throwIfAborted();
        return {
          ...base,
          status: "unverified",
          reason: String(e),
          radii: unavailable,
        };
      }
    }),
  );
  return {
    reference,
    rows,
    request,
    polynomial,
    check,
    source: structuralHash({ R: R ?? null, r, h }),
    inputs: { R: R ?? null, r, h },
    algorithm: "section-check/2",
    radiusTolerance: 1e-10,
    recordedAt: new Date().toISOString(),
  };
}
