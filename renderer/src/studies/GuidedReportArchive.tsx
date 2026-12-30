import { useRef, useState } from "react";
import { planeDownload } from "../graph2d/PlaneActions";
import { encodeGuidedStudyPair, MAX_GUIDED_REPORT_BYTES, readGuidedStudyPair, readGuidedStudyReport } from "./guidedStudyEvidence";

type Snapshot = { raw: string; report: NonNullable<ReturnType<typeof readGuidedStudyReport>> };

function StudySnapshot({ snapshot }: { snapshot: Snapshot }) {
  const { result, details } = snapshot.report;
  const { operation, source } = result.provenance;
  return <>
    <p>{String(details.module)} · {String(details.stage)} · Offline snapshot</p>
    <p>{operation.algorithm} · {result.status} · Revision {source.revision}</p>
    {result.warnings.length > 0 && <ul>{result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
  </>;
}

export function GuidedReportArchive() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [comparison, setComparison] = useState<Snapshot>();
  const [error, setError] = useState("");
  const attempt = useRef(0);
  async function open(file: File | undefined, target: "primary" | "comparison") {
    if (!file) return;
    const current = ++attempt.current;
    try {
      if (file.size > 2 * MAX_GUIDED_REPORT_BYTES + 4096) throw Error("A report pair can contain two snapshots of up to 8 MiB each.");
      const raw = await file.text();
      if (current !== attempt.current) return;
      const value: unknown = JSON.parse(raw);
      const pair = target === "primary" ? readGuidedStudyPair(value) : null;
      if (pair) {
        const [first, second] = pair.map(report => ({ report, raw: JSON.stringify({ ...report.details, evidence: report.result }) }));
        setSnapshot(first); setComparison(second);
      } else {
        if (file.size > MAX_GUIDED_REPORT_BYTES) throw Error("A guided study report can be at most 8 MiB.");
        const report = readGuidedStudyReport(value, null);
        if (!report) throw Error("The downloaded report does not contain matching scientific evidence.");
        if (target === "primary") { setSnapshot({ raw, report }); setComparison(undefined); }
        else setComparison({ raw, report });
      }
      setError("");
    } catch (reason) { if (current === attempt.current) setError((reason as Error).message); }
  }
  const input = (target: "primary" | "comparison") => <input type="file" accept=".json,application/json" onChange={event => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    void open(file, target);
  }}/>;
  return <section className="lab-card" aria-label="Guided study report archive">
    <h3>Guided study report archive</h3>
    <label>Open guided study report {input("primary")}</label>
    {error && <p role="alert">{error}</p>}
    {snapshot && <>
      <StudySnapshot snapshot={snapshot} />
      <button type="button" onClick={() => planeDownload("guided-study-report.json", snapshot.raw)}>Download archived report</button>
      <label>Open comparison report {input("comparison")}</label>
      {comparison && <section aria-label="Guided study comparison">
        <StudySnapshot snapshot={comparison} />
        <button type="button" onClick={() => planeDownload("guided-study-comparison.json", encodeGuidedStudyPair(snapshot.report, comparison.report))}>Download paired reports</button>
        <button type="button" onClick={() => { ++attempt.current; setComparison(undefined); setError(""); }}>Clear comparison</button>
      </section>}
    </>}
  </section>;
}
