import {
  graphImplicitComponents,
  promoteGraph2DToCurve,
  applyGraph2DAuthoring,
  structuralHash,
  ringSection,
  type Graph2DDocument,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import type { Cut } from "../components/RingViews";

export type CutSource =
  | { kind: "ring"; cut: Cut }
  | { kind: "fields"; f: string; g: string; bound: number };
export type SectionLink = {
  doc: string;
  id: string;
  hash: string;
  source: CutSource;
};
export function recipe(source: CutSource) {
  if (source.kind === "fields") return source;
  const { R, r, h, branch } = source.cut;
  return { R, r, h, branch };
}
export function linkStatus(
  doc: Graph2DDocument,
  link: SectionLink,
  source: CutSource,
) {
  const target = doc.source.objects.find((o) => o.id === link.id);
  if (doc.identity.id !== link.doc || !target) return "missing";
  if (structuralHash(target) !== link.hash) return "edited";
  return structuralHash(recipe(source)) === structuralHash(recipe(link.source))
    ? "current"
    : "stale";
}
export function predictLink(
  doc: Graph2DDocument,
  source: CutSource,
  action: Graph2DAuthoringAction,
): SectionLink {
  const scene = applyGraph2DAuthoring(doc, action);
  const object = scene.source.objects.find(
    (o) => o.id === scene.selection.objectId,
  );
  if (!object) throw Error("No section created");
  return {
    doc: doc.identity.id,
    id: object.id,
    hash: structuralHash(object),
    source,
  };
}
export function cutRadius(c: Cut) {
  const { radii } = ringSection(c.R, c.r, c.h);
  if (!radii.length) throw Error("Plane misses the ring");
  return radii[c.branch] ?? radii[0];
}

const style = {
  color: "#09887d",
  lineWidth: 2,
  lineStyle: "solid" as const,
  visible: true,
};
const domain = { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true };
export function sectionDraft(source: CutSource): Graph2DAuthoringAction {
  if (source.kind === "ring") {
    const rho = cutRadius(source.cut);
    return {
      type: "create-parametric",
      draft: {
        label: "Ring section",
        domain,
        style,
        xExpression: rho + "*cos(t)",
        yExpression: rho + "*sin(t)",
      },
    };
  }
  const { f, g, bound } = source;
  if (!(bound > 0 && bound <= 1000) || !f.trim() || !g.trim())
    throw Error("Use two height fields and a finite positive half-width");
  const box = { ...domain, min: -bound, max: bound };
  return {
    type: "create-implicit",
    draft: {
      label: "Surface intersection",
      expression: "(" + f + ")-(" + g + ")",
      domain: box,
      yDomain: box,
      style,
    },
  };
}

export function sectionComponents(doc: Graph2DDocument, link: SectionLink) {
  const o = doc.source.objects.find((p) => p.id === link.id);
  if (
    !o ||
    o.kind !== "implicit" ||
    linkStatus(doc, link, link.source) !== "current"
  )
    return [];
  return graphImplicitComponents(doc, o).components.map((c) => c.key);
}
export function liftSection(
  doc: Graph2DDocument,
  link: SectionLink,
  source: CutSource,
  key?: string,
) {
  if (linkStatus(doc, link, source) !== "current")
    throw Error("Recompute the linked section first");
  if (source.kind === "fields" && !key)
    throw Error("Choose a regular component");
  return promoteGraph2DToCurve(
    doc,
    link.id,
    key ? { key } : undefined,
    source.kind === "ring" ? String(source.cut.h) : source.f,
  );
}
