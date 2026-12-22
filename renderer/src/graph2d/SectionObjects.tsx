import { type Graph2DDocument, type Graph2DSelection } from "@math3d/core";
import { linkStatus, type SectionLink, type CutSource } from "./linkedSections";
export function SectionObjects({
  doc,
  link,
  source,
  select,
  links,
  pick,
}: {
  links: SectionLink[];
  pick: (l: SectionLink) => void;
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
      {links.length > 0 && (
        <details open>
          <summary>Study dependencies · {links.length}</summary>
          <ul>
            {links.map((l) => {
              const o = doc.source.objects.find((o) => o.id === l.id),
                state =
                  l.id === link?.id ? status : linkStatus(doc, l, l.source);
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    aria-pressed={l.id === link?.id}
                    onClick={() => {
                      pick(l);
                      if (o) select?.({ objectId: l.id, probe: null });
                    }}
                  >
                    {l.source.kind === "ring"
                      ? "Ring " +
                        l.source.cut.R +
                        " / " +
                        l.source.cut.r +
                        " · h = " +
                        l.source.cut.h
                      : l.source.f + " = " + l.source.g}{" "}
                    → {l.id}
                  </button>
                  <strong>{state}</strong> ·{" "}
                  {l.visit?.reverse ? "reverse" : "forward"} → 3D Curve{" "}
                  {state === "current" ? "available" : "needs review"}
                </li>
              );
            })}
          </ul>
        </details>
      )}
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
