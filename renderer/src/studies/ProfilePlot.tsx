import { useMemo, useState } from "react";
import type { Graph2DDocument, Graph2DSelection } from "@math3d/core";
import { pointTableStore } from "../graph2d/pointTableStore";
import { linkedProfileEvidence, linkedProfileEvidenceCsv, profileCursor, type LinkedProfileEvidence, type ProfileLink, type StudyProfile } from "./studyProfile";
import "./profilePlot.css";

export const readout = (value: number | null | undefined, digits = 6) =>
  value == null || !Number.isFinite(value) ? "—" : String(Number(value.toPrecision(digits)));

const left = 68, right = 452, top = 14, bottom = 148;
function geometry({ x, series }: StudyProfile) {
  let min = Infinity, max = -Infinity;
  const lo = Math.min(...x), hi = Math.max(...x);
  for (const line of series) for (const v of line.values) {
    if (v !== null && Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
  }
  if (min === max) { const pad = Math.max(1, Math.abs(max)) * 0.05; min -= pad; max += pad; }
  if (!Number.isFinite(max - min) || !Number.isFinite(hi - lo)) return null;
  const px = (v: number) => lo === hi ? (left + right) / 2 : left + (v - lo) / (hi - lo) * (right - left);
  const py = (v: number) => bottom - (v - min) / (max - min) * (bottom - top);
  const traces = series.map(line => {
    let move = true, path = "";
    line.values.forEach((value, i) => {
      if (value === null || !Number.isFinite(value)) { move = true; return; }
      if (!move && line.step) path += "H" + px(x[i]).toFixed(2) + "V" + py(value).toFixed(2);
      else path += (move ? "M" : "L") + px(x[i]).toFixed(2) + " " + py(value).toFixed(2);
      if (move) path += "h0";
      move = !!line.pointsOnly;
    });
    return <path key={line.label} d={path} fill="none" stroke={line.color} strokeWidth={line.pointsOnly ? 5 : 2.5} strokeLinecap="round" />;
  });
  return { px, py, min, max, lo, hi, traces };
}

export function ProfilePlot({ profile, index, onPick, label }: {
  profile: StudyProfile; index: number | null; onPick: (index: number) => void; label: string;
}) {
  const g = useMemo(() => geometry(profile), [profile]);
  if (!g) return <p role="status">No finite samples in this range.</p>;
  const selected = index !== null && profile.x[index] !== undefined ? index : null;
  return <figure className="study-profile" aria-label={label}>
    <figcaption>{profile.series.map(line => <span key={line.label}>
      <i style={{ background: line.color }} />{line.label} <b>{selected == null ? "—" : readout(line.values[selected])}</b>
    </span>)} <small>{profile.unit}</small></figcaption>
    <svg viewBox="0 0 480 183" role="img" aria-label={label} onClick={event => {
      const ctm = event.currentTarget.getScreenCTM();
      if (!ctm) return;
      const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
      const nearest = profile.x.reduce((best, v, i) =>
        Math.abs(g.px(v) - x) < Math.abs(g.px(profile.x[best]) - x) ? i : best, 0);
      onPick(nearest);
    }}>
      {[g.min, (g.min + g.max) / 2, g.max].map((v, i) => <g key={i}>
        <path d={`M${left} ${g.py(v)}H${right}`} stroke="#d7e3ec" />
        <text x={left - 7} y={g.py(v) + 4} textAnchor="end">{readout(v, 3)}</text>
      </g>)}
      <text x={left} y={172} textAnchor="middle">{readout(g.lo, 4)}</text>
      <text x={(left + right) / 2} y={172} textAnchor="middle">{profile.axis}</text>
      <text x={right} y={172} textAnchor="end">{readout(g.hi, 4)}</text>
      {g.traces}
      {selected !== null && <path d={`M${g.px(profile.x[selected])} ${top}V${bottom}`} stroke="#29475f" strokeDasharray="4 3" />}
      {selected !== null && profile.series.map(series => {
        const v = series.values[selected];
        return v != null && Number.isFinite(v) ? <circle key={series.label}
          cx={g.px(profile.x[selected])} cy={g.py(v)} r="4.5" fill={series.color} stroke="white" strokeWidth="1.8" /> : null;
      })}
    </svg>
    <label>{profile.axis} <b>{selected === null ? "—" : readout(profile.x[selected])}</b>
      <input type="range" aria-label={label} min={0} max={profile.x.length - 1} value={selected ?? 0}
        aria-valuetext={selected === null ? "No selection" : `Sample ${selected + 1} of ${profile.x.length}, ${profile.axis} ${readout(profile.x[selected])}`}
        onChange={event => onPick(event.currentTarget.valueAsNumber)} />
    </label>
  </figure>;
}

export function ProfileReturn({ document, link, revisionKey, select, open, download, openNotebook }: {
  document: Graph2DDocument; link: ProfileLink; revisionKey: string | null;
  select: (selection: Graph2DSelection) => void; open: (location: number) => void;
  download: (contents: string, filename: string, mime: string) => void;
  openNotebook?: (evidence: LinkedProfileEvidence) => void;
}) {
  const cursor = profileCursor(document, link, revisionKey, pointTableStore);
  const [pendingGap, setPendingGap] = useState<{ row: number; anchor: number } | null>(null);
  const [exportError, setExportError] = useState(false);
  if (!cursor) return null;
  const gap = pendingGap && pendingGap.anchor === cursor.index ? pendingGap.row : null;
  const checkedEvidence = () => {
    const evidence = linkedProfileEvidence(document, link, revisionKey, pointTableStore, gap);
    setExportError(!evidence);
    return evidence;
  };
  const exportProfile = (format: "json" | "csv") => {
    const evidence = checkedEvidence();
    if (!evidence) return;
    download(format === "json" ? JSON.stringify(evidence, null, 2) : linkedProfileEvidenceCsv(evidence),
      `linked-study-profile.${format}`, format === "json" ? "application/json" : "text/csv;charset=utf-8");
  };
  return <div className="study-profile-return" data-testid="study-profile-return">
    <strong title={link.sourceId}>{link.source} · r{link.sourceRevision}</strong>
    {"error" in cursor ? <span role="status">{cursor.error}</span> : <>
      <input type="range" aria-label="Linked study sample" min={0} max={cursor.rows.length - 1}
        aria-valuetext={gap != null ? "Gap at sample " + (gap + 1) : cursor.location == null ?
          "No linked sample" : "Sample " + (cursor.index + 1) + " of " + cursor.rows.length}
        value={gap ?? Math.max(0, cursor.index)} onChange={event => {
          const i = event.currentTarget.valueAsNumber, selection = cursor.selection(i);
          setPendingGap(selection ? null : { row: i, anchor: cursor.index });
          if (selection) select(selection);
        }} />
      <span role="status">{gap != null ? "Gap at sample " + (gap + 1) :
        cursor.location == null ? "Choose an exact sample" :
          `Sample ${cursor.index + 1} / ${cursor.rows.length} · x = ${readout(cursor.rows[cursor.index].x)} · y = ${readout(cursor.rows[cursor.index].y)} · ` +
          (link.source === "Curves" ? "u = " + readout(cursor.location, 6) :
            link.meshStudy?.stage === "volume" ? "Slab " + (cursor.location + 1) :
            link.meshStudy?.stage === "path" ? (link.meshStudy.levels ? "Level " : "Station ") + cursor.location :
            "Face " + cursor.location)}</span>
      <button type="button" disabled={cursor.location == null || gap !== null}
        onClick={() => { if (cursor.location != null) open(cursor.location); }}>Show in {link.source}</button>
      <button type="button" onClick={() => exportProfile("csv")}>Profile CSV</button>
      <button type="button" onClick={() => exportProfile("json")}>Profile JSON</button>
      {openNotebook && <button type="button" onClick={() => {
        const evidence = checkedEvidence();
        if (evidence) openNotebook(evidence);
      }}>Open profile in Kernel Lab</button>}
      {exportError && <span role="alert">The original profile tables are unavailable.</span>}
    </>}
  </div>;
}
