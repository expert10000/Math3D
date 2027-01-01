import type { FieldVolumeStop, VectorField3DDocument } from "@math3d/core";
import { saveFieldBlob } from "./FieldVtkControls";

/** Rasterized figure and machine-readable caption, without relying on the discarded swap buffer. */
export async function exportFieldFigurePlate(rendererImage: HTMLCanvasElement, {
  title, identity, axes, detail, name, metadata, palette,
}: {
  title: string; identity: VectorField3DDocument["identity"]; axes: string; detail: string; name: string;
  metadata: object; palette?: { stops: readonly FieldVolumeStop[]; range: readonly [number, number]; unit: string };
}) {
  const figure = window.document.createElement("canvas");
  figure.width = 2200; figure.height = 1600;
  const ctx = figure.getContext("2d");
  if (!ctx) throw new Error("The publication canvas is unavailable.");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, figure.width, figure.height);
  ctx.fillStyle = "#122238"; ctx.font = "600 57px sans-serif";
  ctx.fillText(title, 80, 100, 2040);
  const scale = Math.min(2040 / rendererImage.width, 1200 / rendererImage.height);
  const w = rendererImage.width * scale, h = rendererImage.height * scale;
  ctx.fillStyle = "#0d1726"; ctx.fillRect(80, 150, 2040, 1200);
  ctx.drawImage(rendererImage, (2200 - w) / 2, 150 + (1200 - h) / 2, w, h);
  ctx.fillStyle = "#122238"; ctx.font = "35px sans-serif";
  ctx.fillText(detail, 80, 1418, palette ? 1440 : 2040);
  if (palette) {
    const bar = ctx.createLinearGradient(1580, 0, 2115, 0);
    for (const stop of palette.stops) {
      const color = [1, 3, 5].map(i => parseInt(stop.color.slice(i, i + 2), 16));
      bar.addColorStop(stop.position, `rgba(${color.join(",")},${stop.opacity})`);
    }
    ctx.fillStyle = "#0d1726"; ctx.fillRect(1580, 1363, 535, 22);
    ctx.fillStyle = bar; ctx.fillRect(1580, 1363, 535, 22);
    ctx.fillStyle = "#122238"; ctx.font = "25px sans-serif";
    ctx.fillText(`${palette.range[0].toPrecision(5)} → ${palette.range[1].toPrecision(5)} ${palette.unit}`, 1580, 1420, 535);
    ctx.font = "35px sans-serif";
  }
  ctx.fillText(axes, 80, 1473, 2040);
  ctx.font = "28px monospace";
  ctx.fillText(`r${identity.revision}  ${identity.structuralHash}`, 80, 1535, 2040);
  const blob = await new Promise<Blob | null>(resolve => figure.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  saveFieldBlob(`${name}.png`, blob);
  saveFieldBlob(`${name}.json`, new Blob([JSON.stringify({
    ...metadata, title, identity, detail, image: { width: figure.width, height: figure.height },
  }, null, 2)], { type: "application/json" }));
}

export async function exportFieldFigure(rendererImage: HTMLCanvasElement, document: VectorField3DDocument,
  camera: unknown, detail: string, verification: unknown) {
  const axes = document.source.axes.map(a => `${a.label} [${a.unit}]: ${a.min}…${a.max}`).join("   ");
  await exportFieldFigurePlate(rendererImage, { title: document.metadata.title, identity: document.identity,
    axes, detail, name: "field-explorer-figure", metadata: {
    format: "math3d.field-explorer-figure", version: 1,
    reference: document.source.field.kind === "scientific-bundle" ?
      document.source.field.references : null, verification, source: document.source, workspace: document.workspace,
    camera,
  } });
}
