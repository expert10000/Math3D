import {
  applyGraph2DAuthoring, graph2DPointDomain, structuralHash,
  type Graph2DScene, type Graph2DStudyProfileOrigin,
  type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DPointSeriesDraft,
  type Graph2DPointTableStore, type Graph2DSelection,
} from "@math3d/core";
import type { RouteInfo } from "./flowAnalysis";

export type StudySeries = {
  label: string;
  color: string;
  values: readonly (number | null)[];
  pointsOnly?: boolean;
};
export type StudyProfile = {
  axis: string;
  unit: string;
  x: readonly number[];
  series: readonly StudySeries[];
};
export type LinkedProfile = StudyProfile & {
  meshStudy?: Graph2DStudyProfileOrigin["meshStudy"];
  source: "Curves" | "Mesh analysis";
  revisionKey: string;
  /** Curve fraction or child face. A gap has no corresponding selectable source. */
  locations: readonly (number | null)[];
  initial: number | null;
};

export function profileAction(profile: StudyProfile, store: Graph2DPointTableStore): Graph2DAuthoringAction {
  const drafts = profile.series.map((series, column): Graph2DPointSeriesDraft => {
    if (series.values.length !== profile.x.length) throw Error("Study series and coordinates differ in length.");
    const rows = profile.x.map((x, i) => ({ id: "row_" + (i + 1), x, y: series.values[i] }));
    const domain = graph2DPointDomain(rows);
    return {
      label: series.label + " (" + profile.unit + ") · " + profile.axis,
      domain, mode: series.pointsOnly ? "points" : "line", table: store.publish(rows),
      style: { lineWidth: 2, lineStyle: column ? "dashed" : "solid", color: series.color, visible: true },
    };
  });
  if (drafts.length === 1) return { type: "create-point-series", draft: drafts[0] };
  if (drafts.length === 2) return { type: "create-point-series-pair", drafts: [drafts[0], drafts[1]] };
  throw Error("Choose one or two quantities with the same units.");
}

export type ProfileLink = Graph2DStudyProfileOrigin;

/** A matching row is only useful while the same native source revision is available. */
export function matchesProfileSource(link: ProfileLink, source: { id: string; revision: number } | null | undefined) {
  return source?.id === link.sourceId && source.revision === link.sourceRevision;
}

/** Bind only the newly allocated IDs, in the same undo transaction as the point tables. */
export function linkedProfileScene(document: Graph2DDocument, profile: LinkedProfile,
  sourceId: string, sourceRevision: number, store: Graph2DPointTableStore) {
  const action = profileAction(profile, store);
  const scene = applyGraph2DAuthoring(document, action);
  const objects = scene.source.objects.slice(document.source.objects.length);
  const binding = {
    schema: "math3d.study-profile/v1" as const, documentId: document.identity.id,
    ids: objects.map(o => o.id), source: profile.source, sourceId, sourceRevision,
    ...(profile.meshStudy && { meshStudy: profile.meshStudy }),
    revisionKey: structuralHash(profile.revisionKey), locations: profile.locations, initial: profile.initial,
  };
  const studyOrigin: ProfileLink = { ...binding, hash: structuralHash({ binding, objects }) };
  const linked: Graph2DScene = { ...scene, source: { ...scene.source,
    objects: scene.source.objects.map(o => o.kind === "point-series" && binding.ids.includes(o.id)
      ? { ...o, studyOrigin } : o) } };
  return { scene: linked, operation: action.type };
}

export function selectedProfile(document: Graph2DDocument): ProfileLink | null {
  const object = document.source.objects.find(o => o.id === document.selection.objectId);
  return object?.kind === "point-series" && object.studyOrigin?.documentId === document.identity.id
    ? object.studyOrigin : null;
}

/** Require an exact row from the original table. Never snap a missing sample to its neighbour. */
export function profileCursor(document: Graph2DDocument, link: ProfileLink, revisionKey: string | null,
  store: Graph2DPointTableStore) {
  const { objectId, probe } = document.selection;
  if (link.documentId !== document.identity.id || !objectId || !link.ids.includes(objectId)) return null;
  const objects = link.ids.map(id => document.source.objects.find(o => o.id === id));
  const object = objects[link.ids.indexOf(objectId)];
  const { hash, ...binding } = link;
  const originals = objects.map(o => {
    if (o?.kind !== "point-series" || o.studyOrigin?.hash !== hash) return null;
    const { studyOrigin, ...original } = o;
    return original;
  });
  if (!revisionKey || structuralHash(revisionKey) !== link.revisionKey || object?.kind !== "point-series" ||
      originals.includes(null) || structuralHash({ binding, objects: originals }) !== hash)
    return { error: "Source or series changed. Reopen the study to regenerate the profile." };
  const rows = store.resolve(object.table);
  if (!rows || rows.length !== link.locations.length) return { error: "The original sample table is unavailable." };
  const index = probe ? rows.findIndex(row => probe.objectId === objectId && probe.rowId === row.id &&
    probe.x === row.x && probe.y === row.y) : (link.initial ?? -1);
  const selection = (i: number): Graph2DSelection | null => {
    const row = rows[i];
    return row && row.y !== null && link.locations[i] != null ?
      { objectId, probe: { objectId, rowId: row.id, x: row.x, y: row.y } } : null;
  };
  return { rows, selection, index, location: selection(index) ? link.locations[index] : null };
}

/** Group child triangles by physical section and wall, excluding both annular caps. */
export function tubeWallProfile(route: RouteInfo, parents: readonly number[], mean: readonly (number | null)[],
  wall: "Outer" | "Inner", revisionKey: string, initial: number | null): LinkedProfile {
  const locations = route.samples.map((): number | null => null);
  const peak = route.samples.map((): number | null => null);
  if (parents.length !== mean.length) throw Error("Missing triangle correspondence.");
  parents.forEach((parent, i) => {
    const j = route.station[parent];
    if (j === undefined) throw Error("Triangle outside the source route.");
    if (j === null || (parent < route.samples.length * route.stride) !== (wall === "Outer")) return;
    const value = mean[i];
    if (value === null || !Number.isFinite(value) || (peak[j] !== null && peak[j]! >= value)) return;
    locations[j] = i;
    peak[j] = value;
  });
  return {
    source: "Mesh analysis", revisionKey, locations, initial, axis: "s (u)", unit: "u⁻¹",
    x: route.samples.map(row => row.s),
    series: [
      { label: wall + " wall peak |H|", color: "#087f76", values: peak },
      { label: "Centerline κ", color: "#b3511a", values: route.samples.map(row => row.kappa), pointsOnly: true },
    ],
  };
}
