import type { VolumeAnalysisIdentity } from "./analysis";

export type VolumeViewEvidence = {
  sourceKey: string; capturedAt: number;
  views: { label: string; image: string; width: number; height: number }[];
};
// Render immediately before reading WebGL canvases; a preserved drawing buffer is unnecessary.
const renderers = new WeakMap<HTMLCanvasElement, () => void>();
export function registerVolumeViewCapture(canvas: HTMLCanvasElement, render: () => void) {
  renderers.set(canvas, render);
  return () => { renderers.delete(canvas); };
}
export function captureVolumeViewEvidence(source: VolumeAnalysisIdentity): VolumeViewEvidence | undefined {
  if (typeof document === "undefined") return;
  const grid = [...document.querySelectorAll<HTMLElement>('[data-testid="volume-slice-grid"]')]
    .find(element => element.dataset.volumeReportSource === source.key);
  if (!grid) return;
  const views: VolumeViewEvidence["views"] = [];
  for (const pane of grid.querySelectorAll<HTMLElement>(".volume-workspace-pane")) {
    const canvas = pane.querySelector<HTMLCanvasElement>(".volume-pane-content canvas");
    const render = canvas && renderers.get(canvas);
    if (!canvas || !render || !canvas.width || !canvas.height || !pane.getBoundingClientRect().width) continue;
    try {
      render();
      const scale = Math.min(1, 960 / canvas.width, 720 / canvas.height);
      const image = document.createElement("canvas");
      image.width = Math.max(1, Math.round(canvas.width * scale)); image.height = Math.max(1, Math.round(canvas.height * scale));
      const context = image.getContext("2d");
      if (!context) continue;
      context.drawImage(canvas, 0, 0, image.width, image.height);
      const caption = [...(pane.querySelector(".volume-pane-caption")?.children ?? [])].map(element => element.textContent?.trim()).filter(Boolean).join(" · ");
      const legend = pane.querySelector<HTMLElement>(".volume-color-legend")?.innerText.replace(/\s+/g, " ").trim();
      views.push({ label: [caption || "Volume view", legend].filter(Boolean).join(" · "),
        image: image.toDataURL("image/png"), width: image.width, height: image.height });
    } catch { /* A lost or tainted canvas must not prevent exporting the numerical report. */ }
  }
  return views.length ? { sourceKey: source.key, capturedAt: Date.now(), views } : undefined;
}
export const volumeViewEvidenceMatches = (evidence: VolumeViewEvidence | undefined, source: VolumeAnalysisIdentity, status: string) =>
  status === "current" && evidence?.sourceKey === source.key;

export function volumeViewEvidenceHtml(evidence: VolumeViewEvidence | undefined, source: VolumeAnalysisIdentity, status: string) {
  if (!evidence || !volumeViewEvidenceMatches(evidence, source, status)) return "";
  const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const views = evidence.views.filter(view => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(view.image));
  if (!views.length) return "";
  return `<section class="volume-view-evidence" data-testid="volume-report-view-evidence"><h2>Workspace visual evidence</h2><p>Visible views captured ${escape(new Date(evidence.capturedAt).toISOString())}. These images record the current display, including crop and rendering settings; they do not independently verify the report measurements.</p><div class="volume-view-evidence-grid">${views.map(view => `<figure><img src="${view.image}" alt="${escape(view.label)}"/><figcaption>${escape(view.label)}</figcaption></figure>`).join("")}</div></section>`;
}
export const VOLUME_VIEW_EVIDENCE_STYLES = `.volume-view-evidence-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}.volume-view-evidence-grid figure{margin:0;padding:10px;border:1px solid #d5e5ea;border-radius:8px;break-inside:avoid}.volume-view-evidence-grid img{display:block;width:100%;height:auto}.volume-view-evidence-grid figcaption{font-size:11px;color:#527183;margin-top:8px}.volume-view-evidence>p{font-size:11px;color:#637c8e}`;
