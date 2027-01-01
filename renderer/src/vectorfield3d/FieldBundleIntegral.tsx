import { useEffect, useRef, useState } from "react";
import type { Math3DProject } from "@math3d/core";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import { runScientificReduction } from "./runFieldTimeline";
import type { bundleIntegralReport, BundleIntegralRequest } from "./bundleIntegralReport";

type Report = ReturnType<typeof bundleIntegralReport>;
export function FieldBundleIntegral({ recipe, project }: {
  recipe: Omit<BundleIntegralRequest, "transfer">; project?: Math3DProject | null;
}) {
  const [report, setReport] = useState<Report>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const invalidate = () => {
      controller.current?.abort(); setBusy(false); setReport(undefined); setMessage("");
    };
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, invalidate);
    window.addEventListener("focus", invalidate);
    return () => { controller.current?.abort();
      window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, invalidate);
      window.removeEventListener("focus", invalidate); };
  }, []);
  const run = async () => {
    controller.current?.abort();
    const job = new AbortController(); controller.current = job;
    setBusy(true); setMessage(""); setReport(undefined);
    try {
      const transfer = await loadVerifiedVectorFieldTransfer(recipe.document, undefined,
        project ? { project } : undefined);
      const result = await runScientificReduction<Report>({ integral: { ...recipe, transfer } }, job.signal);
      if (!job.signal.aborted) setReport(result);
    } catch (error) { if (!job.signal.aborted) setMessage(String(error)); }
    finally { if (controller.current === job) setBusy(false); }
  };
  return <div><button type="button" disabled={busy} onClick={() => void run()}>Verify and integrate bundle</button>
    {busy && <button type="button" onClick={() => { controller.current?.abort(); setBusy(false); }}>Cancel integration</button>}
    {report && <><p role="status">{report.result.state} · {"absoluteResidual" in report.result
      ? "boundary " + report.result.boundaryValue + ", interior " + report.result.interiorValue +
        ", residual " + report.result.absoluteResidual + ", refinement spread " + report.result.resolutionSpread
      : "integral " + (report.result.value ?? "unavailable") + ", coverage " +
        report.result.completedSamples + "/" + report.result.totalSamples} · {report.result.unit} {report.result.reason}</p>
      <p>{report.sampling}. {report.uncertainty}</p>
      <button type="button" onClick={() => downloadGraph2DResultJson("field-integral.json", report)}>Export integral report</button></>}
    {message && <p role="alert">{message}</p>}</div>;
}
