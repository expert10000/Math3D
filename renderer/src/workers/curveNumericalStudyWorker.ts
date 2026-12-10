/// <reference lib="webworker" />
import { checkCurveNumericalInput, CURVE_NUMERICAL_LIMITS, executeCurveNumericalStudy,
    type CurveNumericalMessage, type CurveNumericalRequest } from "../curveAnalysis/curveNumericalStudy";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (message: CurveNumericalMessage) => scope.postMessage(message);
scope.onmessage = ({ data }: MessageEvent<CurveNumericalRequest>) => {
    try {
        checkCurveNumericalInput(data);
        const result = executeCurveNumericalStudy(data, phase => post({ type: "progress", phase }));
        if (JSON.stringify(result).length * 2 > CURVE_NUMERICAL_LIMITS.outputBytes)
            throw new Error("Curve laboratory output exceeds 4 MiB. Reduce the sample budget.");
        post({ type: "result", result });
    } catch (error) {
        post({ type: "error", message: error instanceof Error ? error.message : String(error) });
    }
};
