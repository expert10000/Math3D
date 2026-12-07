import { useMemo, useState } from "react";
import { compareVolumeReportSnapshots, type VolumeReportSnapshot } from "../volume/volumeReportSnapshots";
import { volumeReportValue, type VolumeScientificReport } from "../volume/volumeScientificReport";
import { resultEvidenceRowsCsv } from "../results/resultPublication";
import { volumeViewEvidenceHtml, VOLUME_VIEW_EVIDENCE_STYLES } from "../volume/volumeViewEvidence";

type Props = { saved: readonly VolumeReportSnapshot[]; live: VolumeScientificReport | null;
  onRemove: (id: string) => void; onExport: (report: VolumeScientificReport) => void; compare?: boolean };
export function VolumeReportHistory({ saved, live, onRemove, onExport, compare }: Props) {
  const [aId, setAId] = useState(""); const [bId, setBId] = useState("live"); const [showUnchanged, setShowUnchanged] = useState(false);
  const [openImages, setOpenImages] = useState<ReadonlySet<string>>(new Set());
  const a = saved.find(snapshot => snapshot.id === aId) ?? saved[0];
  const b = bId === "live" ? live : saved.find(snapshot => snapshot.id === bId)?.report ?? null;
  const rows = useMemo(() => a && b ? compareVolumeReportSnapshots(a.report, b) : [], [a, b]);
  const visible = rows.filter(row => showUnchanged || row.delta !== 0);
  const download = () => {
    const body = resultEvidenceRowsCsv(rows.flatMap(row => [[`${row.quantity}.A (${row.unit})`, row.a], [`${row.quantity}.B (${row.unit})`, row.b],
      [`${row.quantity}.delta (${row.unit})`, row.delta], [`${row.quantity}.percent`, row.percent], [`${row.quantity}.qualification`, row.reason]] as const));
    const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "volume-report-comparison.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const label = (snapshot: VolumeReportSnapshot) => `${snapshot.report.title} · r${snapshot.report.source.volumeRevision} · ${new Date(snapshot.savedAt).toLocaleString()}`;
  const value = (number: unknown, unit: string) => unit === "count" && typeof number === "number" && Number.isSafeInteger(number) ? number.toLocaleString() : volumeReportValue(number);
  if (!compare) return <section className="volume-report-page" data-testid="volume-saved-reports">
    <span className="volume-report-section-label">VERSIONED SNAPSHOTS</span><h3>Saved reports</h3>
    <p>Reports retain their values, source revisions, settings and captured images. Saved status describes the capture time. Up to 8 snapshots / 3 MiB are kept in this app profile; export JSON for a portable copy.</p>
    {!saved.length && <p className="volume-report-empty">Select a report in Analysis, then choose Save snapshot.</p>}
    {saved.map(snapshot => <article className="volume-saved-report" key={snapshot.id}>
      <div><strong>{snapshot.report.title}</strong><span>{snapshot.report.source.label} · r{snapshot.report.source.volumeRevision} · grid {snapshot.report.source.sampledGridRevision}</span>
        <small>{new Date(snapshot.savedAt).toLocaleString()} · {snapshot.report.qualification.status} at capture</small></div>
      <div><button type="button" onClick={() => onExport(snapshot.report)}>Export saved JSON</button><button type="button" onClick={() => onRemove(snapshot.id)} aria-label={`Remove saved ${snapshot.report.title}`}>Remove</button></div>
      <details><summary>Recorded quantities ({snapshot.report.measurements.length})</summary><dl>{snapshot.report.measurements.filter(row => typeof row.value !== "object").map(row => <div key={row.quantity}><dt>{row.quantity}</dt><dd>{value(row.value, row.unit)} {row.unit}</dd></div>)}</dl></details>
      {!!snapshot.report.visualEvidence?.views.length && <details onToggle={event => { if (event.currentTarget.open) setOpenImages(previous => new Set([...previous, snapshot.id])); }}>
        <summary>Captured views ({snapshot.report.visualEvidence.views.length})</summary>
        {openImages.has(snapshot.id) && <><p>Recorded images belong to the saved source revision; the live viewport may differ.</p><style>{VOLUME_VIEW_EVIDENCE_STYLES}</style>
          <div dangerouslySetInnerHTML={{ __html: volumeViewEvidenceHtml(snapshot.report.visualEvidence, snapshot.report.source, snapshot.report.qualification.status) }} /></>}
      </details>}
    </article>)}
  </section>;
  return <section className="volume-report-page" data-testid="volume-report-snapshot-comparison">
    <span className="volume-report-section-label">SAVED / LIVE EVIDENCE</span><h3>Compare report snapshots</h3>
    <p>Deltas require the same Volume, report kind, method, settings and unit, with current evidence in each captured report. A source revision may change. This comparison does not register or resample fields.</p>
    <div className="volume-snapshot-selectors"><label>Report A<select aria-label="Volume snapshot A" value={a?.id ?? ""} onChange={event => setAId(event.target.value)}>
      {!saved.length && <option value="">Save a snapshot first</option>}{saved.map(snapshot => <option key={snapshot.id} value={snapshot.id}>{label(snapshot)}</option>)}
    </select></label><label>Report B<select aria-label="Volume snapshot B" value={bId} onChange={event => setBId(event.target.value)}>
      <option value="live">Live selected report{live ? ` · ${live.title}` : " · unavailable"}</option>{saved.map(snapshot => <option key={snapshot.id} value={snapshot.id}>{label(snapshot)}</option>)}
    </select></label></div>
    {a && b ? <>
      <div className="volume-report-comparison-source"><strong>A: r{a.report.source.volumeRevision} / grid {a.report.source.sampledGridRevision}</strong><strong>B: r{b.source.volumeRevision} / grid {b.source.sampledGridRevision}</strong></div>
      <label className="volume-report-check"><input type="checkbox" checked={showUnchanged} onChange={event => setShowUnchanged(event.target.checked)} /> Show unchanged quantities</label>
      <p>{rows.filter(row => row.delta != null).length} compatible numeric quantities · {rows.filter(row => row.delta == null).length} withheld</p>
      <div className="volume-report-table-scroll"><table><caption className="volume-report-sr-only">Saved and live Volume report deltas</caption><thead><tr><th>Quantity</th><th>A</th><th>B</th><th>Δ B − A</th><th>Change</th></tr></thead>
        <tbody>{visible.map(row => <tr key={row.quantity} data-compatible={row.delta != null}><th scope="row">{row.quantity}<small>{row.unit}</small><small>{row.reason}</small></th>
          <td>{value(row.a, row.unit)}</td><td>{value(row.b, row.unit)}</td><td>{value(row.delta, row.unit)}</td><td>{row.percent == null ? "—" : `${volumeReportValue(row.percent)}%`}</td></tr>)}</tbody></table></div>
      {!visible.length && <p>{rows.length ? "No changed numeric quantities. Enable “Show unchanged quantities” to inspect matching values." : "These reports have no numeric quantities. Select a numerical analysis report to compare."}</p>}
      <button type="button" disabled={!rows.length} onClick={download}>Export comparison CSV</button>
    </> : <p className="volume-report-empty">Save a report snapshot, then select a report in Analysis to compare it with live evidence.</p>}
  </section>;
}
