import { type Graph2DDocument, type Graph2DSelection } from "@math3d/core";
import { linkStatus, type SectionLink, type CutSource } from "./linkedSections";
export function SectionObjects({
  doc,
  link,
  source,
  select,
}: {
  doc: Graph2DDocument;
  link?: SectionLink;
  source: CutSource;
  select?: (s: Graph2DSelection) => void;
}) {
  const status = link ? linkStatus(doc, link, source) : "unlinked";
  return (
    <details open>
      <summary>Mathematical objects · {doc.source.objects.length}</summary>
      <p data-testid="cut-link">
        {source.kind === "ring"
          ? "Ring → plane → circle"
          : "Heights → intersection"}{" "}
        → {link?.id ?? "Graph"} · <strong>{status}</strong>
      </p>
      <div style={{ maxHeight: 110, overflow: "auto" }}>
        {doc.source.objects.map((o) => (
          <button
            type="button"
            key={o.id}
            disabled={!select}
            aria-pressed={doc.selection.objectId === o.id}
            onClick={() => select?.({ objectId: o.id, probe: null })}
          >
            {o.label} · {o.kind}
            {o.id === link?.id ? " · linked" : ""}
          </button>
        ))}
      </div>
    </details>
  );
}
