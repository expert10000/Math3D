import type { NativeGeometryStudy } from "./nativeGeometryStudy";
import type { NativeGeometryQualification } from "./nativeGeometryQualification";

// A full qualification repeats the 9/17/33 study and independently integrates
// the smooth surface. Keep one bounded deadline, but don't block the renderer.
export const NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS = 20_000;
const WATCHDOG_GRACE_MS = 2_000;

export type NativeGeometryQualificationRequest = Readonly<{
  study: NativeGeometryStudy;
  deadlineMs: number;
}>;
export type NativeGeometryQualificationReply =
  | { ok: true; qualification: NativeGeometryQualification }
  | { ok: false; error: string };
export type NativeGeometryQualificationOutcome =
  | { status: "report"; qualification: NativeGeometryQualification }
  | { status: "failed" | "timeout" | "cancelled"; error: string };

type WorkerPort = Pick<Worker, "onmessage" | "onerror" | "onmessageerror" | "postMessage" | "terminate">;

/** One isolated, bounded run; no result (including partial reports) is relabelled. */
export function startNativeGeometryQualification(
  study: NativeGeometryStudy,
  createWorker: () => WorkerPort = () => new Worker(new URL("../workers/nativeGeometryQualificationWorker.ts", import.meta.url), { type: "module" }),
) {
  let worker: WorkerPort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  let resolveResult: (outcome: NativeGeometryQualificationOutcome) => void = () => {};
  const settle = (outcome: NativeGeometryQualificationOutcome) => {
    if (settled) return;
    settled = true;
    if (timer !== undefined) clearTimeout(timer);
    worker?.terminate();
    resolveResult(outcome);
  };
  const result = new Promise<NativeGeometryQualificationOutcome>(resolve => {
    resolveResult = resolve;
    const deadlineMs = Date.now() + NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS;
    try {
      worker = createWorker();
      worker.onmessage = event => {
        const reply = event.data as NativeGeometryQualificationReply;
        if (reply?.ok && reply.qualification?.report?.studyHash === study.reportHash) {
          settle({ status: "report", qualification: reply.qualification });
        } else {
          settle({ status: "failed", error: reply?.ok === false && typeof reply.error === "string" ? reply.error : "Qualification worker returned an unrelated or invalid result." });
        }
      };
      worker.onerror = event => settle({ status: "failed", error: event.message || "Qualification worker failed." });
      worker.onmessageerror = () => settle({ status: "failed", error: "Qualification worker response could not be decoded." });
      timer = setTimeout(() => settle({ status: "timeout", error: "Qualification deadline exceeded; no completed report was returned." }),
        NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS + WATCHDOG_GRACE_MS);
      worker.postMessage({ study, deadlineMs } satisfies NativeGeometryQualificationRequest);
    } catch (error) {
      settle({ status: "failed", error: error instanceof Error ? error.message : "Qualification worker unavailable." });
    }
  });
  return { result, cancel: () => settle({ status: "cancelled", error: "Qualification cancelled." }) };
}
