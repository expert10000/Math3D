import type { CanonicalCurveDefinition, CurveIdentity } from "./contracts";
import type { SavedCurveResultReference } from "./persistence";
import type { CurveResultCard } from "./resultLifecycle";
import { curveResultToSvg } from "./resultLifecycle";
import { qualifyCurveResult } from "./resultQualification";

export type CurveReportEntry = {
  key: string;
  label: string;
  identity: CurveIdentity;
  saved: boolean;
  card: CurveResultCard | null;
};

export function curveReportEntries(definition: CanonicalCurveDefinition,
  cards: readonly CurveResultCard[], saved: readonly SavedCurveResultReference[]): CurveReportEntry[] {
  const references = saved.filter(entry => entry.identity.curveId === definition.identity.curveId);
  const keys = new Set(references.map(entry => entry.resultKey));
  const active = cards.filter(card => card.identity.curveId === definition.identity.curveId);
  return [
    ...active.map(card => ({ key: card.resultKey, label: card.label, identity: card.identity,
      saved: keys.has(card.resultKey), card })),
    ...references.filter(entry => !active.some(card => card.resultKey === entry.resultKey))
      .map(entry => ({ key: entry.resultKey, label: entry.label, identity: entry.identity, saved: true, card: null })),
  ];
}

export const curveReportNumber = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) ? Number(value.toPrecision(6)).toString() : "—";

const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g,
  character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

/** A portable report uses the same qualification gate as the live view and data exports. */
export function curveReportHtml(definition: CanonicalCurveDefinition, entries: readonly CurveReportEntry[]): string {
  const h = escapeHtml;
  const source = definition.source;
  const sourceName = definition.identity.label ?? source.familyId;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Curves report · ${h(sourceName)}</title><style>
body{font:14px/1.6 system-ui,sans-serif;color:#20354c;max-width:1000px;margin:40px auto;padding:0 24px}
header{border-bottom:3px solid #087c87;padding-bottom:18px}h1{margin:4px 0}h2{font-size:20px}h3{margin:0}
.eyebrow{color:#087c87;letter-spacing:.12em;font-size:12px}article{border:1px solid #cbd9df;border-radius:10px;padding:20px;margin:18px 0;break-inside:avoid}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #e1e9ed}
figure{margin:18px 0}figure svg{width:100%;height:auto;max-height:240px}figcaption{font-size:12px;color:#526a7c}
small,footer{color:#526a7c}code{overflow-wrap:anywhere}dt{font-weight:600}dd{margin:0 0 8px}pre{white-space:pre-wrap}
@media print{body{margin:0;max-width:none}article{box-shadow:none}a{color:inherit}}
</style></head><body><header><span class="eyebrow">MATH3D / CURVES / REPORT</span><h1>${h(sourceName)}</h1>
<p>${h(definition.dimension)}D ${h(definition.representation)} · revision ${h(definition.identity.curveRevision)} · ${entries.length} result records</p></header>
<h2>Source and computation basis</h2><dl><dt>Source</dt><dd>${h(definition.identity.curveId)}</dd>
<dt>Fingerprint</dt><dd><code>${h(definition.fingerprint)}</code></dd>
<dt>Domain</dt><dd>${h(definition.domain.parameter)} ∈ [${h(definition.domain.min)}, ${h(definition.domain.max)}]</dd>
<dt>Units</dt><dd>Position: ${h(definition.units.position)} · parameter: ${h(definition.units.parameter)}</dd>
<dt>Sampling</dt><dd>${h(definition.sampling.strategy)} · tolerance ${h(definition.sampling.tolerance ?? "unspecified")}</dd>
<dt>Definition</dt><dd>${Object.entries(source.expressions ?? {}).map(([axis, expression]) => `${h(axis)} = ${h(expression)}`).join("<br>") || h(source.familyId)}</dd></dl>
${definition.warnings.length ? `<h2>Source warnings</h2><ul>${definition.warnings.map(warning => `<li>${h(warning)}</li>`).join("")}</ul>` : ""}
<h2>Result reports</h2>${entries.length ? entries.map(entry => {
    const card = entry.card;
    const qualification = card ? qualifyCurveResult(card, definition) : null;
    const statistics = qualification?.canPublish ? card?.statistics : null;
    return `<article data-status="${qualification?.status ?? "unavailable"}"><h3>${h(entry.label)}</h3>
<p>Revision ${h(entry.identity.curveRevision)} · ${qualification?.status ?? "unavailable"}${entry.saved ? " · saved reference" : ""}</p>
<small>Result key: ${h(entry.key)}</small>
${card && qualification ? `<p>${h(qualification.claim)}. ${h(qualification.reason)} ${h(qualification.verification)}</p>
<p>Method: ${h(card.method)} · engine: ${h(card.backend)} · result version ${h(card.resultVersion)}</p>
${statistics ? `<table><caption>Quantitative summary (${h(card.valueUnit)})</caption><thead><tr><th>Minimum</th><th>Maximum</th><th>Mean</th><th>Valid samples</th></tr></thead><tbody><tr>
<td>${h(curveReportNumber(statistics.minimum))}</td><td>${h(curveReportNumber(statistics.maximum))}</td><td>${h(curveReportNumber(statistics.mean))}</td><td>${statistics.validCount}/${statistics.sampleCount}</td></tr></tbody></table>` : `<p>No quantitative summary ${qualification.canPublish ? "recorded for this result" : "published for this result"}.</p>`}
${qualification.canPublish && card.series ? `<figure>${curveResultToSvg(card, definition)}<figcaption>Recorded samples against ${h(definition.domain.parameter)} · ${h(card.valueUnit)}</figcaption></figure>` : ""}
${qualification.canPublish && card.uncertainty ? `<p>Uncertainty: ${h(card.uncertainty.kind)} · ${h(card.uncertainty.note)}</p>` : ""}
${card.warnings.length ? `<ul>${card.warnings.map(warning => `<li>${h(warning)}</li>`).join("")}</ul>` : ""}`
      : "<p>Saved reference only. Result values are unavailable in this session. Open Analysis to recompute.</p>"}</article>`;
  }).join("") : "<p>No results for this Curve. Apply an analysis preset to create result records.</p>"}
<footer>Math3D Curves · Producer-recorded evidence. Sampling tolerance is not a proven result error bound.</footer></body></html>`;
}
