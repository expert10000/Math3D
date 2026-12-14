import { structuralHash } from "@math3d/core";
import type { CurveReportComparison, CurveReportSnapshot } from "./curveReportSnapshot";
import { curveReportChartSvg, curveReportSourceSvg, reportEscape as h } from "./curveReportChart";
import { curveReportHtml, curveReportNumber as n } from "./curveReport";
import {workflowEvidenceHtml} from "./curveWorkflowEvidence";

export function curveReportPublicationHtml(snapshot: CurveReportSnapshot): string {
  const { analysis: a, definition: d, publication: p } = snapshot;
  const table = (heads: string[], rows: unknown[][]) => `<table><thead><tr>${heads.map(s => `<th>${h(s)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(s => `<td>${h(s ?? "unavailable")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const r = snapshot.reliability, comparison = snapshot.comparison;
  const sourceResults = curveReportHtml(d, snapshot.results);
  const legacy = sourceResults.slice(sourceResults.indexOf("<h2>Result reports</h2>"), sourceResults.indexOf("<footer>"));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(p.title || snapshot.name)}</title>
<style>@page{size:A4 ${p.landscape ? "landscape" : "portrait"};margin:17mm 13mm 18mm}*{box-sizing:border-box}body{font:11px/1.5 Arial,sans-serif;color:#20354c;max-width:1000px;margin:24px auto;padding:0 12px}
header{border-bottom:3px solid #087c87;padding-bottom:12px}h1{overflow-wrap:anywhere;font-size:28px;line-height:1.2;margin:8px 0}h2{overflow-wrap:anywhere;font-size:18px;border-bottom:1px solid #c7dce2;margin-top:24px;break-after:avoid}h3{font-size:14px;break-after:avoid}h4{font-size:12px;break-after:avoid;overflow-wrap:anywhere}p{margin:6px 0}small,.muted{color:#526a7c}.eyebrow{letter-spacing:.12em;font-size:10px;color:#087c87}code{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:10px;margin:10px 0}thead{display:table-header-group}th,td{text-align:left;padding:7px;border-bottom:1px solid #d5e4e9;vertical-align:top;overflow-wrap:anywhere}th{background:#edf5f7}tr{break-inside:avoid}figure{margin:12px 0;break-inside:avoid}figure svg,figure img{display:block;width:100%;height:auto;max-height:270px;object-fit:contain}figcaption{font-size:10px;color:#526a7c}article{padding:10px;border:1px solid #d5e4e9;border-radius:6px;margin:10px 0}dt{font-weight:bold;break-after:avoid}dd{margin:0 0 6px;overflow-wrap:anywhere;break-inside:avoid}.notes{white-space:pre-wrap}footer{margin-top:24px;font-size:10px;color:#526a7c}@media print{body{margin:0;max-width:none;padding:0}a{color:inherit}}
</style></head><body><header><span class="eyebrow">MATH3D / CURVES / SCIENTIFIC REPORT</span><h1>${h(p.title || snapshot.name)}</h1>
<p>${h(d.identity.label)} · ${d.dimension}D ${h(d.representation)} · revision ${d.identity.curveRevision}</p>
<p>${h(p.author)} · Recorded ${h(new Date(snapshot.createdAt).toISOString())}</p><small>Snapshot ${h(snapshot.id)} · ${h(snapshot.checksum)}</small></header>
${p.notes ? `<p class="notes">${h(p.notes)}</p>` : ""}
<h2>1. Source and curve view</h2>
${snapshot.viewerImage ? `<figure><img alt="Captured source curve viewport" src="${snapshot.viewerImage}"><figcaption>Viewport captured for this report's source revision.</figcaption></figure>` : "<p>No viewport capture retained. The source illustration below uses the recorded samples.</p>"}
<figure>${curveReportSourceSvg(a, d.dimension)}<figcaption>Recorded source geometry; invalid sample gaps are retained.</figcaption></figure>
<dl><dt>Source / fingerprint digest</dt><dd>${h(d.identity.curveId)} · ${h(structuralHash(d.fingerprint))}</dd><dt>Domain</dt><dd>${h(d.domain.parameter)} ∈ [${n(d.domain.min)}, ${n(d.domain.max)}]</dd>
<dt>Definition</dt><dd>${Object.entries(d.source.expressions ?? {}).map(([axis, expression]) => `${h(axis)} = ${h(expression)}`).join("<br>") || h(d.source.familyId)}</dd>
<dt>Units / coordinate system</dt><dd>${h(d.units.position)} · ${h(d.units.parameter)} · ${h(d.coordinateSystem)}</dd>
<dt>Source dependencies</dt><dd>${d.dependencies.map(dependency => `${h(dependency.module)}: ${h(dependency.objectId)} r${h(dependency.revision)} (${h(dependency.relation)})`).join("<br>") || "None recorded"}</dd></dl>
<h2>2. Method and measurements</h2><p>${h(a.method)}</p>
<p>Requested samples: ${a.settings.samples}; recorded: ${a.samples.length}. Geometric tolerance: ${n(a.settings.tolerance)}. Regularity threshold: ${n(a.settings.regularityTolerance)}. Curvature threshold: ${n(a.settings.curvatureTolerance)}.</p>
${table(["Quantity", "Value", "Unit / scope"], [["Length estimate",n(a.length),a.joinGap ? "Withheld at a stored join gap" : `${d.units.position}; ${(a.lengthCoverage * 100).toFixed(1)}% domain coverage`],
  ["Adjacent-chord length",n(a.chordLength),d.units.position],["Endpoint closure gap",n(a.closure.gap),d.units.position],["Endpoint tangent angle",n(a.closure.tangentAngle),"rad"],
  ["Declared closed / periodic",`${a.closure.declaredClosed} / ${a.closure.periodic}`,"source declarations"],["Total turning angle",n(a.totalTurningAngle),"rad; sampled"],["Turning number",n(a.turningNumber),"sampled estimate"],
  ["Frenet / Bishop / fallback samples",`${a.frames.frenet} / ${a.frames.bishop} / ${a.frames.fallback}`,"counts"]])}
${table(["Field", "Minimum", "At t", "Mean", "Maximum", "At t", "Valid / total", "Unit"], a.distributions.map(f => [f.label,n(f.min),n(f.minAt),n(f.mean),n(f.max),n(f.maxAt),`${f.valid}/${f.total}`,f.unit]))}
<p class="muted">Extrema are sampled candidates. Means are arithmetic sample means. Length is a numerical estimate; incomplete coverage is not a full-domain length.</p>
<h2>3. Evidence charts</h2>${a.distributions.map(f => `<figure>${curveReportChartSvg(a, f.quantity, a.joinGap ? "parameter" : p.chartAxis ?? "parameter", p.extrema ?? true)}<figcaption>${h(f.label)} · blue: sampled minimum; red: sampled maximum. Invalid values break the curve.</figcaption></figure>`).join("")}
<h3>Recorded moving frames</h3>${table(["t", "Tangent", "Frenet normal", "Bishop normal", "Status"], [...new Set([0,Math.floor(a.samples.length/2),Math.max(0,a.samples.length-1)])].flatMap(i => {
  const s=a.samples[i];if(!s)return[];const v=(p:{x:number;y:number;z:number}|null)=>p?`(${n(p.x)}, ${n(p.y)}, ${n(p.z)})`:"unavailable";
  return [[n(s.t),v(s.tangent),v(s.normal),v(s.bishopNormal),s.regularity]];
}))}<p>All retained frame vectors and sample values are included in the combined JSON export.</p>
<h2>4. Diagnostics and continuity</h2><p>${h(a.continuity.basis)}</p>
${a.continuity.knots.length ? table(["Knot", "Multiplicity", "Continuity bound"],a.continuity.knots.map(k=>[n(k.t),k.multiplicity,`C^${k.order}`])) : "<p>No interior knot multiplicities recorded.</p>"}
<p>${a.singularities.length} singularity or invalid-sample candidates; ${a.inflections.length} inflection candidates; ${a.continuity.tangentJumpCandidates.length} large adjacent-tangent changes.</p>
${a.singularities.length ? table(["Parameter", "Candidate"],a.singularities.slice(0,64).map(s=>[n(s.t),s.kind])) : ""}
${a.singularities.length>64 ? "<p>First 64 candidates shown; all are retained in JSON.</p>" : ""}
<ul>${a.warnings.map(w=>`<li>${h(w)}</li>`).join("") || "<li>No computation warnings recorded.</li>"}</ul>
<h2>5. Numerical reliability</h2>${a.joinGap ? "<p>Length reliability is unavailable across the stored join.</p>" : r ? `<h3>Successive sample grids</h3>${table(["Samples","Length estimate","Difference","Coverage","Mean curvature"],r.convergence.map(row=>[row.samples,n(row.length),n(row.delta),`${(row.coverage*100).toFixed(1)}%`,n(row.curvatureMean)]))}
<h3>Geometric tolerance sensitivity</h3>${table(["Tolerance","Samples","Chord length","Valid"],r.tolerance.map(row=>[n(row.tolerance),row.samples,n(row.length),row.valid]))}
<p>${h(r.note)}</p><ul>${r.tolerance.flatMap(row=>row.warnings.map(w=>`<li>${h(w)}</li>`)).join("")}</ul>` : "<p>No convergence or tolerance study was run for this snapshot. No numerical error bound is claimed.</p>"}
<h2>6. Report comparison</h2>${comparison ? `<p>${h(comparison.before)} → ${h(comparison.after)}. ${h(comparison.reason)}</p>${comparison.compatible ? table(["Quantity","Before","After","Difference","Unit"],comparison.rows.map(row=>[row.quantity,n(row.before),n(row.after),n(row.delta),row.unit])) + comparison.series.map(s=>`<figure>${curveReportComparisonSvg(comparison,s.quantity)}<figcaption>${h(s.quantity)}: ${s.samples.length} aligned samples; RMS difference ${n(s.rms)}; maximum absolute difference ${n(s.maxAbsolute)}.</figcaption></figure>`).join("") : ""}` : "<p>No comparison retained in this snapshot.</p>"}
<h2>7. Recorded analysis results</h2>${legacy}
${snapshot.workflows?.length?`<h2>8. Retained workflow studies</h2><p>These immutable studies retain their own source generations and settings, including historical before/after evidence. They are not silently recomputed for the current source.</p>${snapshot.workflows.map(workflowEvidenceHtml).join("")}`:""}
<footer>Producer-recorded evidence. Sampling tolerance, successive-grid differences and sensitivity estimates are not proven error bounds. No independent mathematical verification is implied.</footer></body></html>`;
}
const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g,'""')}"`;
export function curveReportPublicationCsv(snapshot: CurveReportSnapshot): string {
  const rows: unknown[][] = [["section","quantity","parameter","value","unit","valid"]];
  const { analysis, definition } = snapshot;
  rows.push(["summary","length", "",analysis.length,definition.units.position,analysis.length !== null && analysis.lengthCoverage >= .999999]);
  if (analysis.joinGap) {
    const { gap, tolerance, message } = analysis.joinGap;
    rows.push(["diagnostic", "join gap", "", gap, definition.units.position, gap !== null],
      ["diagnostic", "join tolerance", "", tolerance, definition.units.position, true],
      ["diagnostic", "length unavailable", "", message, "", false]);
  }
  for (const field of snapshot.analysis.distributions) for (const sample of snapshot.analysis.samples)
    rows.push(["samples",field.quantity,sample.t,sample[field.quantity],field.unit,sample[field.quantity] != null]);
  for (const row of snapshot.comparison?.rows ?? []) rows.push(["comparison",row.quantity,"",row.delta,row.unit,row.delta != null]);
  for(const study of snapshot.workflows??[])study.rows.forEach((row,index)=>rows.push([`workflow:${study.kind}`,study.label,index,JSON.stringify(Object.fromEntries(study.columns.map((column,i)=>[column,row[i]]))),"",true]));
  return `# Math3D Curve report: ${JSON.stringify({id:snapshot.id,source:snapshot.definition.identity,fingerprint:snapshot.definition.fingerprint,settings:snapshot.analysis.settings,method:snapshot.analysis.method})}\n${rows.map(r=>r.map(cell).join(",")).join("\n")}`;
}
export function curveReportComparisonSvg(comparison: CurveReportComparison, quantity: string): string {
  const s=comparison.series.find(s=>s.quantity===quantity), values=s?.samples??[];
  const xs=values.map(r=>r.t), ys=values.flatMap(r=>[r.before,r.after]);
  const minX=xs.length?Math.min(...xs):0,maxX=xs.length?Math.max(...xs):1,minY=ys.length?Math.min(...ys):0,maxY=ys.length?Math.max(...ys):1;
  const x=(n:number)=>45+550*(n-minX)/Math.max(1e-14,maxX-minX), y=(n:number)=>190-155*(n-minY)/Math.max(1e-6,maxY-minY);
  const path=(key:"before"|"after")=>values.map((r,i)=>`${i && r.t-values[i-1].t <= (maxX-minX)/127*1.1?"L":"M"}${x(r.t)},${y(r[key])}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 230" role="img"><rect width="640" height="230" fill="white"/><text x="45" y="18" font-size="12">${h(quantity)} · aligned parameter domain</text><path d="${path("before")}" fill="none" stroke="#2563eb" stroke-width="2"/><path d="${path("after")}" fill="none" stroke="#c44841" stroke-width="2"/><text x="45" y="217" fill="#2563eb" font-size="11">Before (blue)</text><text x="200" y="217" fill="#c44841" font-size="11">After (red)</text></svg>`;
}
