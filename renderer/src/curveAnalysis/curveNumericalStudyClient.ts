import { checkCurveNumericalInput, CURVE_NUMERICAL_LIMITS, type CurveNumericalMessage,
    type CurveNumericalRequest, type CurveNumericalResult } from "./curveNumericalStudy";

export function runCurveNumericalStudy(request: CurveNumericalRequest, signal: AbortSignal,
    onProgress: (phase: string) => void): Promise<CurveNumericalResult> {
    return new Promise((resolve, reject) => {
        let worker: Worker | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let finished = false;
        const finish = (settle: () => void) => {
            if (finished) return;
            finished = true;
            signal.removeEventListener("abort", cancel);
            clearTimeout(timer);
            if (worker) {
                worker.onmessage = worker.onerror = worker.onmessageerror = null;
                worker.terminate();
            }
            settle();
        };
        const fail = (error: unknown) => finish(() => reject(error));
        const cancel = () => fail(signal.reason);

        try {
            signal.throwIfAborted();
            checkCurveNumericalInput(request);
            worker = new Worker(new URL("../workers/curveNumericalStudyWorker.ts", import.meta.url), { type: "module" });
            worker.onmessage = ({ data }: MessageEvent<CurveNumericalMessage>) => {
                if (data?.type === "progress") onProgress(data.phase);
                else if (data?.type === "error") fail(new Error(data.message));
                else if (data?.type === "result" && (data.result?.kind === request.kind
                    || (request.kind === "distance" && data.result?.kind === "distance-unavailable")))
                    finish(() => resolve(data.result));
                else fail(new Error("Curve laboratory worker returned an unexpected result."));
            };
            worker.onerror = () => fail(new Error("Curve laboratory worker could not start or complete the study."));
            worker.onmessageerror = () => fail(new Error("Curve laboratory worker returned unreadable data."));
            timer = setTimeout(() => fail(new Error("Curve laboratory study timed out. Reduce the sample budget and retry.")), CURVE_NUMERICAL_LIMITS.timeoutMs);
            signal.addEventListener("abort", cancel, { once: true });
            worker.postMessage(request);
        } catch (error) {
            fail(error);
        }
    });
}
