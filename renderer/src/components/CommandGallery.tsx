import { useState } from "react";
import {
  ATLAS_SURFACES,
  createAtlasReference,
  createAtlasSurfaceDocument,
  galleryStudies,
  prepareNativeSurface,
  surfaceProjection,
} from "@math3d/core";
import type { OpenCommandSurface } from "./SurfaceCommandView";

export function CommandGallery({
  insert,
  onOpen,
}: {
  insert: (source: string) => void;
  onOpen?: OpenCommandSurface;
}) {
  const [key, select] = useState("torus"),
    [message, tell] = useState("");
  const record = ATLAS_SURFACES.find((s) => s.id === key);
  const reference =
    record && createAtlasReference(record.id, key === "torus" ? { R: 3, r: 1 } : record.defaults);
  const study = galleryStudies.find((row) => row[0] === key);
  const preview = reference ? surfaceProjection(createAtlasSurfaceDocument(reference)) : undefined;
  const text = preview?.snapshot ?? study?.[1];
  function open() {
    if (!reference || !onOpen) return;
    try {
      const doc = createAtlasSurfaceDocument(reference, crypto.randomUUID());
      const [u, v] = prepareNativeSurface(doc).axes;
      onOpen(doc, [(u.min + u.max) / 2, (v.min + v.max) / 2], "surface", "gallery");
    } catch (error) {
      tell(String(error));
    }
  }
  return (
    <details>
      <summary>Command gallery</summary>
      <select
        aria-label="Gallery example"
        value={key}
        style={{ maxWidth: "100%" }}
        onChange={(e) => {
          select(e.target.value);
          tell("");
        }}
      >
        {ATLAS_SURFACES.map((s) => (
          <option key={s.id} value={s.id}>
            Surface · {s.label}
          </option>
        ))}
        {galleryStudies.map(([name]) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</pre>
      <p>{preview?.loss ?? study?.[2]}</p>
      {text && (
        <button type="button" onClick={() => insert(text)}>
          Edit gallery snapshot
        </button>
      )}
      {reference && onOpen && (
        <button type="button" onClick={open}>
          Open gallery surface
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
