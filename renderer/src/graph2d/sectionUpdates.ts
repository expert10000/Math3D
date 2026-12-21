import {
  applyGraph2DAuthoring,
  structuralHash,
  type Graph2DAuthoringAction,
  type Graph2DDocument,
} from "@math3d/core";
import { allLinks, type History } from "./sectionHistory";
import {
  linkStatus,
  regenerateCut,
  type SectionLink,
  type CutSource,
} from "./linkedSections";

export function previewUpdates(doc: Graph2DDocument, h: History) {
  const active = h.link,
    next = h.steps[h.index];
  if (!active || active.source.kind !== "ring" || next.kind !== "ring")
    throw Error("Choose a linked ring");
  const { R, r } = active.source.cut;
  const shared = R !== next.cut.R || r !== next.cut.r;
  const changes: {
    link: SectionLink;
    source: CutSource;
    action: Extract<Graph2DAuthoringAction, { type: "edit-parametric" }>;
  }[] = [];
  const conflicts: string[] = [];
  for (const l of allLinks(h)) {
    if (
      l.source.kind !== "ring" ||
      (l.id !== active.id &&
        (!shared || !active.family || active.family!==l.family || l.source.cut.R !== R || l.source.cut.r !== r))
    )
      continue;
    const source: CutSource =
      l.id === active.id
        ? next
        : {
            kind: "ring",
            cut: { ...l.source.cut, R: next.cut.R, r: next.cut.r },
          };
    const status = linkStatus(doc, l, source);
    if (status === "current") continue;
    try {
      const action = regenerateCut(doc, l, source);
      if (action.type !== "edit-parametric") throw Error("Invalid target");
      changes.push({ link: l, source, action });
    } catch (e) {
      conflicts.push(l.id + " · " + (e as Error).message);
    }
  }
  return { changes, conflicts, shared, before: doc.identity.structuralHash };
}
export function confirmUpdates(
  doc: Graph2DDocument,
  h: History,
  expected: string,
) {
  const preview = previewUpdates(doc, h);
  if (
    expected !== structuralHash(preview) ||
    preview.conflicts.length ||
    !preview.changes.length
  )
    throw Error("Resolve conflicts and preview the current changes first");
  const action: Graph2DAuthoringAction = {
    type: "section-batch",
    before: preview.before,
    edits: preview.changes.map(({ action: { objectId, draft } }) => ({
      objectId,
      draft,
    })),
  };
  const scene = applyGraph2DAuthoring(doc, action);
  const updated = allLinks(h).map((l) => {
    const change = preview.changes.find((x) => x.link.id === l.id);
    if (!change) return l;
    const object = scene.source.objects.find((o) => o.id === l.id)!;
    return { ...l, source: change.source, hash: structuralHash(object) };
  });
  const link = updated.find((l) => l.id === h.link!.id)!;
  return {
    action,
    history: { ...h, link, links: updated.filter((l) => l.id !== link.id) },
  };
}
