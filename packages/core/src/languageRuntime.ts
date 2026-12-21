import { parseSessionProgram, LanguageError } from "./languageParser";
import { planLanguage } from "./languagePlan";
import { commandRegistry } from "./languageRegistry";
import { createLanguageSession } from "./languageSession";
import { resolvePackages, type NativePackage } from "./languagePackages";
import { structuralHash } from "./documentIdentity";

const version = 1,
  profile = "native/1",
  algorithm = "session/1";
export type RuntimeRequest =
  | { version: 1; op: "batch"; sources: string[] }
  | { version: 1; op: "discover"; prefix?: string }
  | {
      version: 1;
      op: "plan" | "evaluate" | "replay";
      source: string;
      packages?: NativePackage[];
      expected?: string;
    };
export type RuntimeReply = {
  version: 1;
  profile: "native/1";
  status:
    | "ready"
    | "exact"
    | "approximate"
    | "partial"
    | "model"
    | "unsupported"
    | "cancelled"
    | "error"
    | "mismatch";
  code?: string;
  message?: string;
  result?: unknown;
  evidence?: string;
  signatures?: unknown;
  plan?: ReturnType<typeof planLanguage>;
  pins?: string[];
};
function wire(v: unknown) {
  return JSON.stringify(v, (_, item) => {
    if (typeof item === "number" && !Number.isFinite(item)) throw Error("Nonfinite output");
    return typeof item === "bigint" ? String(item) : item;
  });
}
function classify(
  result: ReturnType<ReturnType<typeof createLanguageSession>["run"]>,
): RuntimeReply["status"] {
  const v = result.value as { kind?: string; precision?: string; data?: { status?: string } } | undefined;
  if (v?.data?.status === "partial") return "partial";
  if (result.precision === "binary64" || v?.precision === "binary64" || typeof v === "number")
    return "approximate";
  return v?.kind === "Symbolic" || v?.precision === "exact" ? "exact" : "model";
}

// Each request has a private atomic session. There is deliberately no project
// capability, provider handle or ambient state in the JSON protocol.
export function createNativeRuntime() {
  const cache = new Map<string, string>();
  function execute(input: unknown, signal?: AbortSignal): RuntimeReply {
    const base = { version, profile } as const;
    function failure(code: string, message: string, status: RuntimeReply["status"] = "error"): RuntimeReply {
      return { ...base, status, code, message };
    }
    try {
      if (signal?.aborted) return failure("LANG010", "Cancelled", "cancelled");
      if (!input || typeof input !== "object" || Array.isArray(input) || wire(input).length > 16384)
        return failure("LANG001", "Expected bounded JSON request");
      const r = input as RuntimeRequest;
      if (r.version !== 1) return failure("LANG004", "Unsupported request version", "unsupported");
      if (r.op === "batch") {
        if (
          !Array.isArray(r.sources) ||
          !r.sources.length ||
          r.sources.length > 8 ||
          !r.sources.every((s) => typeof s === "string" && s.length <= 1024) ||
          Object.keys(r).some((k) => !["op", "version", "sources"].includes(k))
        )
          return failure("LANG001", "Expected 1–8 independent sources");
        const result: RuntimeReply[] = [];
        let length = 0;
        for (const source of r.sources) {
          const item = execute({ version, op: "evaluate", source }, signal);
          length += wire(item).length;
          if (length > 131072)
            return { ...base, status: "partial", result, code: "LANG010", message: "Batch output limit" };
          result.push(item);
          if (item.status === "cancelled") break;
        }
        return { ...base, status: result.every((i) => i.evidence) ? "ready" : "partial", result };
      }
      if (r.op === "discover") {
        const prefix = r.prefix === undefined ? "" : r.prefix;
        if (
          typeof prefix !== "string" ||
          prefix.length > 64 ||
          Object.keys(r).some((k) => !["version", "op", "prefix"].includes(k))
        )
          return failure("LANG001", "Expected signature prefix");
        const signatures = commandRegistry
          .filter((c) => c.head.startsWith(prefix))
          .map(({ head, syntax, domain, effect, exactness, help, example }) => ({
            head,
            syntax,
            domain,
            effect,
            exactness,
            help,
            example,
          }));
        return { ...base, status: "ready", signatures };
      }
      if (
        !["plan", "evaluate", "replay"].includes(r.op) ||
        typeof r.source !== "string" ||
        r.source.length > 1024 ||
        Object.keys(r).some(
          (k) =>
            !["version", "op", "source", "packages", ...(r.op === "replay" ? ["expected"] : [])].includes(k),
        ) ||
        (r.op === "replay" && (typeof r.expected !== "string" || !/^sha256:[a-f0-9]{64}$/.test(r.expected)))
      )
        return failure("LANG001", "Invalid operation, source or replay evidence");
      const pkg = resolvePackages(r.packages === undefined ? [] : r.packages);
      const source = pkg.source ? pkg.source + ";" + r.source : r.source;
      const parsed = parseSessionProgram(source);
      const plan = planLanguage(source, { frontend: false, signal });
      const issue = plan.diagnostics[0];
      if (issue)
        return failure(issue.code, issue.message, plan.status === "cancelled" ? "cancelled" : "unsupported");
      if (plan.panel || plan.steps.some((s) => s.effect === "document" || s.effect === "frontend"))
        return failure("LANG007", "Frontend required", "unsupported");
      const pure = plan.steps.every((s) => s.effect === "pure");
      if (pkg.source && plan.steps.some((s) => s.span.start > pkg.source.length && s.effect !== "pure"))
        return failure("LANG009", "Package consumers must be pure", "unsupported");
      if (r.op === "plan") return { ...base, status: "ready", plan, pins: pkg.pins };
      // Normalized tokens plus raw source preserve diagnostic spans and source provenance.
      const key = wire([profile, algorithm, parsed.normalized, source, pkg.pins, r.packages ?? []]);
      const hit = r.op === "evaluate" && pure ? cache.get(key) : undefined;
      if (hit) return JSON.parse(hit);
      const value = createLanguageSession().run(source, { signal });
      if (value.effects.length) return failure("LANG007", "Project capability required", "unsupported");
      const result = JSON.parse(wire(value));
      const evidence = structuralHash({ key, result });
      if (r.op === "replay" && r.expected !== evidence)
        return failure("LANG008", "Replay differs from recorded input or output", "mismatch");
      const reply: RuntimeReply = { ...base, status: classify(value), result, evidence, pins: pkg.pins };
      if (pure && r.op === "evaluate" && wire(reply).length <= 32768) {
        if (cache.size >= 8) cache.delete(cache.keys().next().value!);
        cache.set(key, wire(reply));
      }
      return reply;
    } catch (e) {
      return failure(
        e instanceof LanguageError ? e.code : "LANG001",
        e instanceof Error ? e.message : "Runtime error",
        signal?.aborted ? "cancelled" : "error",
      );
    }
  }
  return { execute, clear: () => cache.clear(), size: () => cache.size };
}
