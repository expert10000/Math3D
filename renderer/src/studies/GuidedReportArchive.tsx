import { useRef, useState } from "react";
import { planeDownload } from "../graph2d/PlaneActions";
import { readGuidedStudyReport } from "./guidedStudyEvidence";

const MAX_GUIDED_REPORT_BYTES = 8 * 1024 * 1024;

export function GuidedReportArchive() {
  const [snapshot, setSnapshot] = useState<{ raw: string; report: NonNullable<ReturnType<typeof readGuidedStudyReport>> }>();
  const [error, setError] = useState("");
  const attempt = useRef(0);
  return <section className="lab-card" aria-label="Guided study report archive">
    <h3>Guided study report archive</h3>
    <label>Open guided study report <input type="file" accept=".json,application/json" onChange={async event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (!file) return;
      const current = ++attempt.current;
      try {
        if (file.size > MAX_GUIDED_REPORT_BYTES) throw Error("A guided study report can be at most 8 MiB.");
        const raw = await file.text();
        const report = readGuidedStudyReport(JSON.parse(raw), null);
        if (!report) throw Error("The downloaded report does not contain matching scientific evidence.");
        if (current === attempt.current) { setSnapshot({ raw, report }); setError(""); }
      } catch (reason) { if (current === attempt.current) setError((reason as Error).message); }
    }}/></label>
    {error && <p role="alert">{error}</p>}
    {snapshot && <>
      <p>{String(snapshot.report.details.module)} · {String(snapshot.report.details.stage)} · Offline snapshot</p>
      <p>{snapshot.report.result.provenance.operation.algorithm} · {snapshot.report.result.status} · Revision {snapshot.report.result.provenance.source.revision}</p>
      {snapshot.report.result.warnings.length > 0 && <ul>{snapshot.report.result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      <button type="button" onClick={() => planeDownload("guided-study-report.json", snapshot.raw)}>Download archived report</button>
    </>}
  </section>;
}
