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
  | {
      kind: "fields";
      f: string;
      g: string;
      bound: number;
      driver?: {
        min: number;
        max: number;
        includeMin: boolean;
        includeMax: boolean;
      };
      probe?: [number, number, number];
    };
export type SectionLink = {
  doc: string;
  id: string;
  hash: string;
  source: CutSource;
  visit?: WalkVisit;
  family?: string;
};
export function recipe(source: CutSource) {
  if (source.kind === "fields") {
    const { probe, ...model } = source;
    return model;
  }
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
  const d = source.driver;
  const x = d
    ? {
        min: Math.max(d.min, -bound),
        max: Math.min(d.max, bound),
        includeMin: d.min < -bound || d.includeMin,
        includeMax: d.max > bound || d.includeMax,
      }
    : box;
  if (!(x.min < x.max)) throw Error("Driver range outside this view");
  return {
    type: "create-implicit",
    draft: {
      label: "Surface intersection",
      expression: "(" + f + ")-(" + g + ")",
      domain: x,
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
 if(source.kind==="fields"&&link.visit&&matchVisit(regularWalks(doc,link),link.visit)!==key)throw Error("Select the branch again after a split or ambiguous match");
 return promoteGraph2DToCurve(
    doc,
    link.id,
    key ? { key,reverse:link.visit?.reverse??false } : undefined,
    source.kind === "ring" ? String(source.cut.h) : source.f,
  );
}

export function regenerateCut(
  doc: Graph2DDocument,
  link: SectionLink,
  source: CutSource,
): Graph2DAuthoringAction {
  if (linkStatus(doc, link, source) !== "stale")
    throw Error("Regeneration needs an unchanged target and a changed source.");
  const before = doc.source.objects.find((o) => o.id === link.id)!;
  const style = doc.display.objects.find((o) => o.objectId === link.id)!;
  const action = sectionDraft(source);
  const props = {
    label: before.label,
    style: {
      color: style.color,
      lineWidth: style.lineWidth,
      lineStyle: style.lineStyle,
      visible: style.visible,
    },
  };
  if (before.kind === "parametric" && action.type === "create-parametric")
    return {
      type: "edit-parametric",
      objectId: link.id,
      draft: { ...action.draft, ...props },
    };
  if (before.kind === "implicit" && action.type === "create-implicit")
    return {
      type: "edit-implicit",
      objectId: link.id,
      draft: { ...action.draft, ...props },
    };
  throw Error("Changed section type. Create a new object.");
}
// Explicit reverse synchronization preserves the selected branch, h and tube radius.
export function readCircle(doc: Graph2DDocument, link: SectionLink): Cut {
  const target = doc.source.objects.find((o) => o.id === link.id);
  if (
    doc.identity.id !== link.doc ||
    target?.kind !== "parametric" ||
    link.source.kind !== "ring"
  )
    throw Error("Select the linked ring");
  const a = /^([0-9]+(?:\.[0-9]+)?)\*cos\(t\)$/.exec(target.xExpression.source);
  if (
    !a ||
    target.yExpression.source !== a[1] + "*sin(t)" ||
    target.domain.min !== 0 ||
    target.domain.max !== domain.max ||
    !target.domain.includeMin ||
    !target.domain.includeMax
  )
    throw Error("Expected a complete circle with matching radii");
  const c = link.source.cut,
    R = c.R + (Number(a[1]) - cutRadius(c));
  if (!(R > c.r && R <= 10)) throw Error("Circle exceeds ring controls");
  return { ...c, R };
}

export type WalkVisit = {
  key: string;
  point: readonly [number, number];
  count: number;
  closed: boolean;
  clipped: boolean;
  reverse: boolean;
};
type Walk = ReturnType<typeof graphImplicitComponents>["components"][number];
export function regularWalks(doc: Graph2DDocument, link: SectionLink) {
  const o = doc.source.objects.find((o) => o.id === link.id);
  return o?.kind === "implicit" &&
    linkStatus(doc, link, link.source) === "current"
    ? graphImplicitComponents(doc, o).components
    : [];
}
export function walkVisit(paths: Walk[], key: string, reverse = false) {
  const path = paths.find((p) => p.key === key);
  if (!path) throw Error("Select a current walk");
  return {
    key,
    point: path.points[Math.floor(path.points.length / 2)],
    count: paths.length,
    closed: path.closed,
    clipped: path.clipped,
    reverse,
  };
}
export function matchVisit(paths: Walk[], visit?: WalkVisit) {
  if (!visit) return paths.length === 1 ? paths[0].key : undefined;
  if (paths.length !== visit.count) return;
  if (paths.some((p) => p.key === visit.key)) return visit.key;
  const [x, y] = visit.point;
  const hits = paths
    .filter((p) => p.closed === visit.closed && p.clipped === visit.clipped)
    .map((p) => {
      let distance = Infinity;
      for (const [u, v] of p.points)
        distance = Math.min(distance, Math.hypot(x - u, y - v));
      return {
        distance,
        key: p.key,
        tolerance: Math.max(1e-7, (2 * p.length) / p.points.length),
      };
    })
    .sort((a, b) => a.distance - b.distance);
  const best = hits[0];
  if (
    !best ||
    best.distance > best.tolerance ||
    (hits[1] && hits[1].distance <= best.distance + best.tolerance)
  )
    return;
  return best.key;
}
