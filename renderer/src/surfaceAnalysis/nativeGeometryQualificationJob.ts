import type { NativeGeometryStudy } from "./nativeGeometryStudy";
import { qualifyNativeGeometryStudy, type NativeGeometryQualification } from "./nativeGeometryQualification";
import QualificationWorker from "../workers/nativeGeometryQualificationWorker.ts?worker&inline";

// A full qualification repeats the 9/17/33 study and independently integrates
// the smooth surface. Keep one bounded deadline, but don't block the renderer
// on the normal worker path. The production inline worker avoids loading a
// separate module from an Electron file:// origin.
export const NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS = 20_000;
export const NATIVE_GEOMETRY_WORKER_STARTUP_MS = 2_000;
const WATCHDOG_GRACE_MS = 2_000;

export type NativeGeometryQualificationRequest = Readonly<{
  study: NativeGeometryStudy;
  deadlineMs: number;
}>;
export type NativeGeometryQualificationReply =
  | { started: true }
  | { ok: true; qualification: NativeGeometryQualification }
  | { ok: false; error: string };
export type NativeGeometryQualificationOutcome =
  | { status: "report"; qualification: NativeGeometryQualification }
  | { status: "failed" | "timeout" | "cancelled"; error: string };

type WorkerPort = Pick<Worker, "onmessage" | "onerror" | "onmessageerror" | "postMessage" | "terminate">;
type StartupFallback = (study: NativeGeometryStudy, deadlineMs: number) => NativeGeometryQualification;

// Electron opens the production UI from file://. If the isolated worker cannot
// even acknowledge its request, preserve the pre-worker native execution path,
// under the SAME deadline and exact scientific policy. Never retry a started
// calculation, a scientific limit/partial report, or a numerical failure.
const desktopStartupFallback: StartupFallback = (study, deadlineMs) =>
  qualifyNativeGeometryStudy(study, study.report.source, { deadlineMs });

/** One isolated, bounded run; no result (including partial reports) is relabelled. */
export function startNativeGeometryQualification(
  study: NativeGeometryStudy,
  createWorker: () => WorkerPort = () => new QualificationWorker(),
  startupFallback: StartupFallback | undefined = globalThis.location?.protocol === "file:" ? desktopStartupFallback : undefined,
) {
  let worker: WorkerPort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startupTimer: ReturnType<typeof setTimeout> | undefined;
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  let started = false, settled = false, fallingBack = false;
  let resolveResult: (outcome: NativeGeometryQualificationOutcome) => void = () => {};
  const clearStartup = () => {
    if (startupTimer !== undefined) clearTimeout(startupTimer);
    startupTimer = undefined;
  };
  const terminateWorker = () => {
    const current = worker;
    worker = undefined;
    current?.terminate();
  };
  const settle = (outcome: NativeGeometryQualificationOutcome) => {
    if (settled) return;
    settled = true;
    clearStartup();
    if (timer !== undefined) clearTimeout(timer);
    if (fallbackTimer !== undefined) clearTimeout(fallbackTimer);
    terminateWorker();
    resolveResult(outcome);
  };
  const publish = (qualification: NativeGeometryQualification) => {
    if (qualification?.report?.studyHash !== study.reportHash) {
      settle({ status: "failed", error: "Qualification worker returned an unrelated or invalid result." });
    } else {
      settle({ status: "report", qualification });
    }
  };
  const result = new Promise<NativeGeometryQualificationOutcome>(resolve => {
    resolveResult = resolve;
    const deadlineMs = Date.now() + NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS;
    const startupFailed = (error: string) => {
      if (settled || fallingBack) return;
      if (started || !startupFallback) {
        settle({ status: "failed", error });
        return;
      }
      fallingBack = true;
      clearStartup();
      terminateWorker();
      console.warn("Native geometry qualification worker startup unavailable; using bounded desktop fallback:", error);
      // Yield before exceptional local execution, so cancellation/unmount can
      // still prevent it. The native solver checks the original deadline.
      fallbackTimer = setTimeout(() => {
        if (settled) return;
        try { publish(startupFallback(study, deadlineMs)); }
        catch (error) {
          settle({ status: "failed", error: error instanceof Error ? error.message : "Qualification failed." });
        }
      }, 0);
    };
    timer = setTimeout(() => settle({ status: "timeout", error: "Qualification deadline exceeded; no completed report was returned." }),
      NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS + WATCHDOG_GRACE_MS);
    try {
      const current = worker = createWorker();
      current.onmessage = event => {
        if (settled || worker !== current) return;
        const reply = event.data as NativeGeometryQualificationReply;
        if (reply && "started" in reply && reply.started === true) {
          started = true;
          clearStartup();
        } else if (reply && "ok" in reply && reply.ok === true) {
          publish(reply.qualification);
        } else {
          // A scientific/worker response is not a startup failure.
          settle({ status: "failed", error: reply && "ok" in reply && reply.ok === false && typeof reply.error === "string" ? reply.error : "Qualification worker returned an unrelated or invalid result." });
        }
      };
      current.onerror = event => {
        if (worker === current) startupFailed(event.message || "Qualification worker failed.");
      };
      current.onmessageerror = () => {
        if (worker === current) startupFailed("Qualification worker response could not be decoded.");
      };
      if (startupFallback) startupTimer = setTimeout(() => startupFailed("No worker start acknowledgement."), NATIVE_GEOMETRY_WORKER_STARTUP_MS);
      current.postMessage({ study, deadlineMs } satisfies NativeGeometryQualificationRequest);
    } catch (error) {
      startupFailed(error instanceof Error ? error.message : "Qualification worker unavailable.");
    }
  });
  return { result, cancel: () => settle({ status: "cancelled", error: "Qualification cancelled." }) };
}
