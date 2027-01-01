import type { VectorField3DDocument } from "@math3d/core";
import { saveFieldBlob } from "./FieldVtkControls";

/** Rasterized figure and machine-readable caption, without relying on the discarded swap buffer. */
export async function exportFieldFigure(rendererImage: HTMLCanvasElement, document: VectorField3DDocument,
  camera: unknown, detail: string, verification: unknown) {
  const figure = window.document.createElement("canvas");
  figure.width = 2200; figure.height = 1600;
  const ctx = figure.getContext("2d");
  if (!ctx) throw new Error("The publication canvas is unavailable.");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, figure.width, figure.height);
  ctx.fillStyle = "#122238"; ctx.font = "600 57px sans-serif";
  ctx.fillText(document.metadata.title, 80, 100, 2040);
  const scale = Math.min(2040 / rendererImage.width, 1200 / rendererImage.height);
  const w = rendererImage.width * scale, h = rendererImage.height * scale;
  ctx.fillStyle = "#0d1726"; ctx.fillRect(80, 150, 2040, 1200);
  ctx.drawImage(rendererImage, (2200 - w) / 2, 150 + (1200 - h) / 2, w, h);
  ctx.fillStyle = "#122238"; ctx.font = "35px sans-serif";
  ctx.fillText(detail, 80, 1418, 2040);
  const axes = document.source.axes.map(a => `${a.label} [${a.unit}]: ${a.min}…${a.max}`).join("   ");
  ctx.fillText(axes, 80, 1473, 2040);
  ctx.font = "28px monospace";
  ctx.fillText(`r${document.identity.revision}  ${document.identity.structuralHash}`, 80, 1535, 2040);
  const blob = await new Promise<Blob | null>(resolve => figure.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  saveFieldBlob("field-explorer-figure.png", blob);
  saveFieldBlob("field-explorer-figure.json", new Blob([JSON.stringify({
    format: "math3d.field-explorer-figure", version: 1, title: document.metadata.title,
    identity: document.identity, reference: document.source.field.kind === "scientific-bundle" ?
      document.source.field.references : null, verification, source: document.source, workspace: document.workspace,
    detail, camera, image: { width: figure.width, height: figure.height },
  }, null, 2)], { type: "application/json" }));
}
