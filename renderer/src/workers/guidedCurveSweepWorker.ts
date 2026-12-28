import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveMeshSettings } from "../curveAnalysis/curveMesh";
import { restoreCurveReportSource } from "../curveAnalysis/curveReportExecution";
import type { CurveReportSource } from "../curveAnalysis/curveReportSource";
import { buildGuidedCurveSweep } from "../studies/curveStudy";

export type GuidedCurveSweepRequest = {
  definition: CanonicalCurveDefinition;
  evaluator: CurveReportSource;
  settings: Partial<CurveMeshSettings>;
};

self.onmessage = ({ data }: MessageEvent<GuidedCurveSweepRequest>) => {
  try {
    const curve = restoreCurveReportSource(data.evaluator);
    if (!curve) throw new Error("This Curve source has no portable sweep evaluator.");
    self.postMessage({ result: buildGuidedCurveSweep(curve, data.definition, data.settings) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
