import type { ScientificWorkflowRun, ScientificWorkflowStep } from "@math3d/core";
import type { ComputeJobRecord } from "../features/computeCenter/scientificJobTelemetry";

export type FlowStage = Readonly<{ name: string; state: "observed" | "pending" | "not-recorded" | "failed"; detail: string }>;
const safeToken = (value: string | undefined) => value && /^[a-zA-Z0-9._:-]{1,120}$/.test(value) ? value : "not recorded";
export function projectBrokerFlow(job: ComputeJobRecord): readonly FlowStage[] {
  const terminal = job.status === "complete" || job.status === "failed" || job.status === "cancelled";
  const attempts = job.attempts ?? [];
  return [
    { name: "Request / command", state: "not-recorded", detail: "Input, assumptions and command are not captured by this telemetry." },
    { name: "Job", state: "observed", detail: job.status },
    { name: "Routing", state: attempts.length ? "observed" : terminal ? "not-recorded" : "pending",
      detail: attempts.length ? `${attempts.length} recorded attempt(s)` : "No settled attempt receipt" },
    { name: "Provider", state: attempts.length ? "observed" : "not-recorded",
      detail: attempts.map(a => `${safeToken(a.backendId)} @ ${safeToken(a.backendVersion)}: ${a.outcome}`).join("; ") || "Provider execution not recorded" },
    { name: "Result", state: job.status === "complete" ? "observed" : terminal ? "failed" : "pending",
      detail: job.status === "complete" ? (job.resultId ? `Saved result: ${safeToken(job.resultId)}` : "Completed; no saved result reference") :
        terminal ? `${job.status} (${safeToken(job.failureCode)})` : "Awaiting settlement" },
    { name: "Verification", state: "not-recorded", detail: "Completion is not mathematical validation." },
  ];
}
export const publicJobId = (id: string) => safeToken(id);
export type WorkflowExecutionOutcome = Readonly<
  { status: "succeeded"; run: ScientificWorkflowRun; startedAt: string; finishedAt: string } |
  { status: "failed" | "cancelled" | "timeout" | "unavailable"; startedAt: string; finishedAt: string }
>;
export const ARCHITECTURE_EXAMPLE_TIMEOUT_MS = 15_000;
type WorkerPort = Pick<Worker, "onmessage" | "onerror" | "postMessage" | "terminate">;
/** Same bounded registered workflow worker as ScientificWorkflowEditor. No direct provider calls. */
export function startArchitectureWorkflow(steps: readonly ScientificWorkflowStep[],
  createWorker: () => WorkerPort = () => new Worker(new URL("../workflows/scientificWorkflowWorker.ts", import.meta.url), { type: "module" }),
  timeoutMs = ARCHITECTURE_EXAMPLE_TIMEOUT_MS) {
  const startedAt = new Date().toISOString();
  let worker: WorkerPort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  let finish: (outcome: WorkflowExecutionOutcome) => void = () => {};
  const settle = (outcome: Omit<Extract<WorkflowExecutionOutcome,{status:"succeeded"}>,"startedAt"|"finishedAt"> |
      { status: "failed" | "cancelled" | "timeout" | "unavailable" }) => {
    if (settled) return;
    settled = true;
    if (timer !== undefined) clearTimeout(timer);
    worker?.terminate();
    finish({ ...outcome, startedAt, finishedAt: new Date().toISOString() });
  };
  const result = new Promise<WorkflowExecutionOutcome>(resolve => {
    finish = resolve;
    try {
      worker = createWorker();
      worker.onmessage = event => {
        const data = event.data as { ok?: boolean; result?: ScientificWorkflowRun; progress?: unknown } | null;
        if (data?.ok && data.progress) return;
        if (data?.ok && data.result) settle({ status: "succeeded", run: data.result });
        else settle({ status: "failed" });
      };
      worker.onerror = () => settle({ status: "failed" });
      timer = setTimeout(() => settle({ status: "timeout" }), timeoutMs);
      worker.postMessage({ steps, options: { mode: "all", skipUnchanged: false } });
    } catch { settle({ status: "unavailable" }); }
  });
  return { result, cancel: () => settle({ status: "cancelled" }) };
}
