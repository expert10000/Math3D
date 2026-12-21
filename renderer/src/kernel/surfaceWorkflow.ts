import {
  checkRingEdit,
  previewRingEdit,
  structuralHash,
  surfaceProjection,
  surfaceReceipt,
  updateAtlasSurfaceDocument,
  verifySurfaceReceipt,
  runSurfaceCommand,
  type SurfaceDocument,
} from "@math3d/core";
import { SurfaceDocumentAdapter } from "../surfaceAnalysis/surfaceDocumentAdapter";
import { surfaceEditorSeed } from "../projects/nativeProjectRestore";
import { recordStudy } from "./studyHistory";

export function recordSurface(
  doc: SurfaceDocument,
  origin: Parameters<typeof surfaceReceipt>[1],
  artifact?: string,
) {
  try {
    const receipt = surfaceReceipt(doc, origin, artifact);
    recordStudy(
      "Surface · " + origin,
      { command: receipt.operation.snapshot, source: doc.identity },
      receipt,
      "projected",
    );
  } catch (e) {
    recordStudy("Surface · " + origin, doc.identity, String(e), "unavailable");
  }
}

export function commitRing(adapter: SurfaceDocumentAdapter, review: ReturnType<typeof previewRingEdit>) {
  const before = adapter.document();
  const reference = checkRingEdit(before, review);
  const updated = updateAtlasSurfaceDocument(before, reference);
  surfaceEditorSeed(updated);
  const doc = adapter.commitSource(updated.source, before.identity.structuralHash);
  recordSurface(doc, "command");
  return doc;
}

export function exportSurface(adapter: SurfaceDocumentAdapter, kind: "snapshot" | "reference" | "history") {
  const doc = adapter.document(),
    projection = surfaceProjection(doc);
  if (!projection.snapshot) throw Error(projection.loss);
  const payload =
    kind === "history"
      ? adapter.replayBundle()
      : kind === "reference"
        ? doc.identity
        : { command: projection.snapshot, loss: projection.loss };
  const body = {
    format: "math3d.surface-workflow/1",
    kind,
    payload,
    receipt: surfaceReceipt(doc, "history"),
  };
  const text = JSON.stringify({ ...body, hash: structuralHash(body) });
  if (new TextEncoder().encode(text).length > 1000000) throw Error("Surface history exceeds export limit");
  return text;
}

// A saved reference is a guard. It never creates or updates an object.
export function resolveSurfaceExport(text: string, current?: SurfaceDocument) {
  if (text.length > 1000000) throw Error("Surface export too large");
  const { hash, ...body } = JSON.parse(text);
  if (
    body.format !== "math3d.surface-workflow/1" ||
    hash !== structuralHash(body) ||
    body.receipt?.origin !== "history"
  )
    throw Error("Invalid surface workflow");
  if (body.kind === "reference") {
    if (
      !current ||
      structuralHash(current.identity) !== structuralHash(body.payload) ||
      !verifySurfaceReceipt(current, body.receipt)
    )
      throw Error("Source missing or stale");
    return { kind: "reference" as const, document: current };
  }
  if (body.kind === "history") {
    const adapter = SurfaceDocumentAdapter.fromReplayBundle(body.payload);
    const doc = adapter.document();
    if (!verifySurfaceReceipt(doc, body.receipt)) throw Error("Replay differs from recorded source");
    surfaceEditorSeed(doc);
    return { kind: "history" as const, adapter };
  }
  if (
    body.kind === "snapshot" &&
    typeof body.payload.command === "string" &&
    body.payload.command === body.receipt.operation.snapshot &&
    body.payload.command.length <= 1024
  ) {
    const { checksum, ...receipt } = body.receipt;
    if (receipt.version !== 1 || checksum !== structuralHash(receipt) || body.payload.loss !== receipt.loss)
      throw Error("Invalid snapshot receipt");
    const plot = runSurfaceCommand(body.payload.command);
    if (typeof plot !== "object" || !("document" in plot)) throw Error("Expected an analytic chart");
    return { kind: "snapshot" as const, source: body.payload.command as string };
  }
  throw Error("Unsupported surface export");
}
