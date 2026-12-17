import type { NativeGeometryStudy } from "./nativeGeometryStudy";
import { nativeGeometryQualificationSteps, qualifyNativeGeometryStudy, type NativeGeometryQualification, type NativeGeometryQualificationPhase } from "./nativeGeometryQualification";
import QualificationWorker from "../workers/nativeGeometryQualificationWorker.ts?worker&inline";

// One bounded deadline for the same scientific policy on both host routes.
// The production inline browser worker avoids local-file module restrictions.
export const NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS = 20_000;
export const NATIVE_GEOMETRY_WORKER_STARTUP_MS = 2_000;
const WATCHDOG_GRACE_MS = 2_000;

export type NativeGeometryQualificationRequest = Readonly<{
  study: NativeGeometryStudy;
  deadlineMs: number;
}>;
export type NativeGeometryQualificationReply =
  | { started: true }
  | { phase: NativeGeometryQualificationPhase }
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

/** One bounded run; no retry or relabelling of a scientific result. */
export function startNativeGeometryQualification(
  study: NativeGeometryStudy,
  createWorker?: () => WorkerPort,
  startupFallback: StartupFallback | undefined = globalThis.location?.protocol === "file:" ? desktopStartupFallback : undefined,
  onPhase?: (phase: NativeGeometryQualificationPhase) => void,
) {
  let worker: WorkerPort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startupTimer: ReturnType<typeof setTimeout> | undefined;
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  let desktopTimer: ReturnType<typeof setTimeout> | undefined;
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
    if (desktopTimer !== undefined) clearTimeout(desktopTimer);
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
    // The Windows production renderer uses --jitless. The previous two
    // isolated-worker attempts did not return a result in the built Electron
    // acceptance test, even though browser workers completed. On the actual
    // Electron bridge, run the identical calculation in the established
    // renderer realm, yielding to the event loop between scientific stages.
    // Browser/file-origin harnesses without that bridge retain the worker.
    if (!createWorker && typeof window !== "undefined" && window.appRuntime) {
      // Like postMessage, take a private snapshot so asynchronous UI changes
      // cannot alter the evidence between stages.
      let steps: ReturnType<typeof nativeGeometryQualificationSteps>;
      try {
        const snapshot = structuredClone(study);
        steps = nativeGeometryQualificationSteps(snapshot, snapshot.report.source, { deadlineMs, shouldCancel: () => settled });
      } catch (error) {
        settle({ status: "failed", error: error instanceof Error ? error.message : "Qualification request could not be copied." });
        return;
      }
      const advance = () => {
        if (settled) return;
        try {
          const next = steps.next();
          if (next.done) publish(next.value);
          else {
            onPhase?.(next.value);
            desktopTimer = setTimeout(advance, 0);
          }
        } catch (error) {
          settle({ status: "failed", error: error instanceof Error ? error.message : "Qualification failed." });
        }
      };
      desktopTimer = setTimeout(advance, 0);
      return;
    }
    try {
      const current = worker = (createWorker ?? (() => new QualificationWorker()))();
      current.onmessage = event => {
        if (settled || worker !== current) return;
        const reply = event.data as NativeGeometryQualificationReply;
        if (reply && "started" in reply && reply.started === true) {
          started = true;
          clearStartup();
        } else if (reply && "phase" in reply) {
          onPhase?.(reply.phase);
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
