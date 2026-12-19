import { verificationRecord } from "./mathVerification";
import { createScientificJobRequest, createStableDocumentId, structuralHash,
  type CanonicalJsonValue, type ScientificSourceGeneration } from "@math3d/core";
import { createInProcessScientificJobService, createScientificExecutionBroker,
  ScientificTransportError, type ScientificExecutionBackend, type ScientificBrokerAttempt } from "@math3d/kernel";
import { supported, validRequest, type MathBridge, type Provider, type Request, type Runtime } from "@math3d/core/mathExecution";
import { floating, nativeOperation, normalizeOutput } from "./mathProviders";

export type Policy = {
  provider: Provider | "auto"; exact: boolean; highPrecision: boolean; openSource: boolean;
  offline: boolean; fallback: boolean; verify: boolean;
};
export const defaults: Policy = { provider: "auto", exact: false, highPrecision: false,
  openSource: false, offline: true, fallback: false, verify: false };
export const providers: Provider[] = ["native", "sage", "python", "wolfram"];
export const local: Partial<Record<Provider, Runtime>> = { native: { available: true, version: "1" } };
export type Inventory = typeof local;
export async function discover(bridge: MathBridge, policy = defaults): Promise<Inventory> {
  const inventory = { ...local };
  await Promise.all(providers.slice(1).map(async p => {
    if (p === "wolfram" && (policy.offline || policy.openSource)) return;
    const start = Date.now();
    try {
      const probe = await bridge.probe(p,policy);
      if (typeof probe?.available !== "boolean" || typeof probe.version !== "string" ||
          (probe.available && !probe.version.trim()) || probe.version.length > 80 ||
          (probe.reason !== undefined && typeof probe.reason !== "string")) throw Error("Malformed probe");
      inventory[p] = probe;
    } catch { inventory[p] = { available: false, version: "", reason: "Probe failed" }; }
    const checkedAt = Date.now();
    inventory[p] = { ...inventory[p]!, checkedAt, elapsedMs: Math.max(0, checkedAt - start) };
  }));
  return inventory;
}
/** Preserve the v1 saved policy. A selected engine with fallback is a preference. */
export function previewMathRoute(request:Request,policy:Policy,inventory:Inventory) {
  const mode=policy.provider==="auto"?"Auto":policy.fallback?"Prefer":"Pinned";
  const decimal=request.method==="evaluate50"||request.method==="evaluate";
  const arithmetic=decimal?"decimal":floating.includes(request.method)?"binary64":"exact";
  const restriction=policy.exact&&arithmetic!=="exact"?"Exact arithmetic required":
    policy.highPrecision&&arithmetic==="binary64"?"This method only supports binary64":
    policy.highPrecision&&decimal&&(request.digits??50)<50?"Select at least 50 digits":null;
  const candidates=providers.map(provider=>{
    const runtime=inventory[provider];
    const reason=restriction??(
      provider==="wolfram"&&(policy.offline||policy.openSource)?"Excluded by offline or open-source policy":
      !supported(provider,request.method)?"Unsupported operation":
      !validRequest(provider,request)?"Unsupported input shape or domain":
      !runtime?.available?runtime?.reason||"Runtime not discovered":null);
    return {provider,version:runtime?.version??"",reason};
  });
  const eligible=candidates.filter(c=>!c.reason).map(c=>c.provider);
  const pin=policy.provider;
  if(pin!=="auto"&&eligible.includes(pin))eligible.unshift(...eligible.splice(eligible.indexOf(pin),1));
  const blocked=restriction??(pin!=="auto"&&!eligible.includes(pin)&&mode==="Pinned"?
    pin+" unavailable, excluded by policy or unsupported":!eligible.length?"No matching runtime. Check input, policies and discovery.":
    policy.verify&&eligible.length<2?"Verification requires two available providers":null);
  const order=blocked?[]:policy.fallback?eligible:eligible.slice(0,1);
  return {version:1 as const,mode,arithmetic,domain:request.domain,digits:decimal?request.digits??50:null,
    candidates,order,comparison:!blocked&&policy.verify?eligible:[],blocked,attemptLimit:policy.fallback?2:1};
}
export function routes(request:Request,policy:Policy,inventory:Inventory) {
  const plan=previewMathRoute(request,policy,inventory);
  if(plan.blocked)throw Error(plan.blocked);
  return plan.order;
}
const limits = { maxInputBytes: 8192, maxOutputBytes: 65536, maxMemoryBytes: 8388608, maxWorkUnits: 100000 };
export async function executeMath(request: Request, policy: Policy, inventory: Inventory,
    bridge: MathBridge | undefined, signal: AbortSignal, document?: {
      source: ScientificSourceGeneration; current: () => ScientificSourceGeneration | null;
    }, onAttempts?: (id:string, attempts:readonly ScientificBrokerAttempt[])=>void) {
  const plan=previewMathRoute(request,policy,inventory);
  if(plan.blocked)throw Error(plan.blocked);
  // Detach the plan inputs before any asynchronous dispatch.
  request=structuredClone(request);
  policy={...policy};
  inventory=structuredClone(inventory);
  const order=plan.order;
  const source = document?.source ?? { documentId: createStableDocumentId("math", request),
    revision: 1, generation: 1, structuralHash: structuralHash(request) };
  const resolveSource = document?.current ?? (() => source);
  const operationType = "math.provider." + request.method.toLowerCase();
  const startedAt = Date.now();
  const deadlineAt = startedAt + 90000;
  function adapter(provider: Provider): ScientificExecutionBackend {
    let busy = false;
    const service = createInProcessScientificJobService({ resolveSource, adapters: [{
      operationType, execute: async ({ payload, jobId }, context) => {
        context.checkpoint();
        const input = payload as unknown as Request;
        if (!validRequest(provider, input)) throw Error("Invalid input");
        const raw = provider === "native" ? nativeOperation(input) : await bridge!.run(provider, jobId, input, policy);
        context.checkpoint();
        if (raw === "math3d-worker-busy") {
          busy = true;
          throw Error("Worker busy");
        }
        return normalizeOutput(input, raw) as CanonicalJsonValue;
      },
    }] });
    return {
      backendId: provider, backendVersion: inventory[provider]!.version, priority: 100,
      transport: provider === "native" ? "in-process" : "worker", supportsCancellation: true,
      discover: () => ({ available: true, operations: [{ operationType, retrySafety: "idempotent", ...limits }] }),
      execute: async job => {
        busy = false;
        const outcome = await service.submit(job);
        if (busy && !outcome.ok && outcome.code === "adapter-failed")
          throw new ScientificTransportError("transport-unavailable", "Worker busy", true);
        return outcome;
      },
      cancel: id => {
        service.cancel(id);
        if (provider !== "native") return bridge?.cancel(id);
      },
    };
  }
  async function submit(candidates: Provider[], fallback: boolean) {
    signal.throwIfAborted();
    const jobId = "job-" + crypto.randomUUID();
    const broker = createScientificExecutionBroker({ resolveSource, backends: candidates.map(adapter),
      maxAttemptsPerBackend: fallback ? 2 : 1 });
    const cancel = () => broker.cancel(jobId);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const job = createScientificJobRequest({ jobId, source, limits: { ...limits, deadlineAt },
        operation: { type: operationType, payload: request as unknown as CanonicalJsonValue } });
      const result = await broker.submit(job, { preferredBackendIds: candidates, allowFallback: fallback });
      onAttempts?.(jobId,result.attempts);
      signal.throwIfAborted();
      if (!result.ok) throw Error(result.scientificFailure?.message || result.message);
      const output = result.result.output as ReturnType<typeof normalizeOutput>;
      return { ...result.backend, jobId, attempts: result.attempts, output, evidence: verificationRecord(request, output, jobId) };
    } finally { signal.removeEventListener("abort", cancel); }
  }
  const primary = await submit(order, policy.fallback);
  const remaining=plan.comparison.filter(p=>!primary.attempts.some(a=>a.backendId===p));
  if(policy.verify&&!remaining.length)throw Error("No independent provider remains after retries");
  const comparison=policy.verify?await submit(remaining.slice(0,1),false):null;
  let verified: boolean | null = null;
  if (comparison) {
    // Factor order and redistribution of units differ. Both products have already
    // been reconstructed in Q[x]. Quadrature error estimators need not coincide.
    if (request.method === "quadrature") {
      const [a] = primary.output.value as number[];
      const [b] = comparison.output.value as number[];
      verified = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    } else verified = request.method === "factor" ||
      JSON.stringify(primary.output) === JSON.stringify(comparison.output);
  }
  return { source, request, policy, plan, primary, comparison, verified, startedAt, elapsedMs: Date.now() - startedAt,
    fallback: primary.backendId !== order[0] ? "Worker busy" : policy.provider !== "auto" && policy.provider !== primary.backendId
      ? "Requested provider unavailable, unsupported or excluded by policy" : null };
}
