import {
  applyGraph2DAuthoring, graph2DPointDomain, graph2DPublicationCSVCell, structuralHash,
  type Graph2DScene, type Graph2DStudyProfileOrigin,
  type Graph2DAuthoringAction, type Graph2DDocument, type Graph2DPointRow, type Graph2DPointSeriesDraft,
  type Graph2DPointTableStore, type Graph2DSelection,
} from "@math3d/core";
import { routeWallStation, type RouteInfo } from "./flowAnalysis";

import type { MeshStudyResult } from "./meshStudyModel";

// The chosen triangle is the representative of its own histogram bin.
// Empty bins never acquire a live source by proximity.
export function qualityProfile(quality: Extract<MeshStudyResult, {stage: "quality"}>, face: number): LinkedProfile {
  const locations = quality.firstFace.map(i => i < 0 ? null : i);
  if (Number.isFinite(quality.angles[face])) {
    const bin = Math.max(0, Math.min(11, Math.floor(quality.angles[face] / 5)));
    if (locations[bin] !== null) locations[bin] = face;
  }
  const initial = locations.indexOf(face);
  return { ...quality.distribution, source: "Mesh analysis", meshStudy: { stage: "quality" },
    revisionKey: quality.fingerprint, locations, initial: initial < 0 ? null : initial };
}

export type StudySeries = {
  label: string;
  color: string;
  values: readonly (number | null)[];
  pointsOnly?: boolean;
  step?: boolean;
};
export type StudyProfile = {
  axis: string;
  unit: string;
  x: readonly number[];
  series: readonly StudySeries[];
};
export type LinkedProfile = StudyProfile & {
  meshStudy?: Graph2DStudyProfileOrigin["meshStudy"];
  tubeStudy?: Graph2DStudyProfileOrigin["tubeStudy"];
  source: "Curves" | "Mesh analysis";
  revisionKey: string;
  /** Curve fraction or child face. A gap has no corresponding selectable source. */
  locations: readonly (number | null)[];
  initial: number | null;
};
export type HistoricalStudyProfile = StudyProfile & {
  source: Omit<NonNullable<Graph2DStudyProfileOrigin["historical"]>, "table" | "id">;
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
  sourceId: string, sourceRevision: number, store: Graph2DPointTableStore, historical?: HistoricalStudyProfile) {
  let action = profileAction(profile, store);
  if (historical) {
    const previous = profileAction(historical, store);
    if (!profile.tubeStudy || action.type !== "create-point-series" || previous.type !== "create-point-series" ||
        historical.unit !== profile.unit || historical.axis !== profile.axis || historical.x.length > 2048)
      throw Error("Compare two route series on the same physical axes with at most 2,048 historical rows.");
    // The historical comparison is authored in the same undo transaction but has no live return.
    action = { type: "create-point-series-pair", drafts: [{ ...previous.draft,
      style: { ...previous.draft.style, lineStyle: "dashed" } }, action.draft] };
  }
  const scene = applyGraph2DAuthoring(document, action);
  const objects = scene.source.objects.slice(document.source.objects.length + (historical ? 1 : 0));
  const companion = historical && scene.source.objects[document.source.objects.length];
  const binding = {
    schema: "math3d.study-profile/v1" as const, documentId: document.identity.id,
    ids: objects.map(o => o.id), source: profile.source, sourceId, sourceRevision,
    ...(profile.meshStudy && { meshStudy: profile.meshStudy }),
    ...(profile.tubeStudy && { tubeStudy: profile.tubeStudy }),
    ...(historical && companion?.kind === "point-series" && { historical: {
      ...historical.source, id: companion.id, table: companion.table,
    } }),
    axes: { x: profile.axis, yUnit: profile.unit },
    revisionKey: structuralHash(profile.revisionKey), locations: profile.locations, initial: profile.initial,
  };
  const studyOrigin: ProfileLink = { ...binding, hash: structuralHash({ binding, objects }) };
  const linked: Graph2DScene = { ...scene, source: { ...scene.source,
    objects: scene.source.objects.map(o => o.kind === "point-series" && binding.ids.includes(o.id)
      ? { ...o, studyOrigin } : o) } };
  return { scene: linked, operation: action.type };
}

export function selectLinkedTubeStation(document: Graph2DDocument, profile: LinkedProfile,
  source: { id: string; revision: number }, index: number, store: Graph2DPointTableStore) {
  const child = profile.locations[index];
  if (child == null) return null;
  for (const object of [...document.source.objects].reverse()) {
    if (object.kind !== "point-series" || !object.studyOrigin || object.studyOrigin.ids[0] !== object.id ||
        object.studyOrigin.source !== "Mesh analysis" || object.studyOrigin.meshStudy ||
        !!object.studyOrigin.tubeStudy !== !!profile.tubeStudy ||
        object.studyOrigin.axes?.x !== profile.axis || object.studyOrigin.axes?.yUnit !== profile.unit ||
        !matchesProfileSource(object.studyOrigin, source) ||
        object.studyOrigin.locations[index] !== child) continue;
    const graph = { ...document, selection: { objectId: object.id, probe: null } };
    const cursor = profileCursor(graph, object.studyOrigin, profile.revisionKey, store);
    // Reuse an existing face plot only if its complete grid, mask and
    // ordinate match. Distinct faces may share both centroid and angle.
    if (cursor && !("error" in cursor) && cursor.rows[index]?.x === profile.x[index]) {
      if (!profile.tubeStudy && (cursor.rows.length !== profile.x.length ||
          cursor.rows.some((row, i) => row.x !== profile.x[i] || row.y !== profile.series[0].values[i] ||
            object.studyOrigin!.locations[i] !== profile.locations[i]))) continue;
      const selected = cursor.selection(index);
      if (selected) return selected;
    }
  }
  return null;
}

export function selectedProfile(document: Graph2DDocument): ProfileLink | null {
  const object = document.source.objects.find(o => o.id === document.selection.objectId);
  return object?.kind === "point-series" && object.studyOrigin?.documentId === document.identity.id
    ? object.studyOrigin : null;
}

function verifiedProfileObjects(document: Graph2DDocument, link: ProfileLink, revisionKey: string | null) {
  if (link.documentId !== document.identity.id || !revisionKey || structuralHash(revisionKey) !== link.revisionKey) return null;
  const { hash, ...binding } = link;
  const objects = [];
  for (const id of link.ids) {
    const object = document.source.objects.find(o => o.id === id);
    if (object?.kind !== "point-series" || object.studyOrigin?.hash !== hash) return null;
    const { studyOrigin, ...original } = object;
    objects.push(original);
  }
  return structuralHash({ binding, objects }) === hash ? objects : null;
}

function profileRowIndex({ objectId, probe }: Graph2DSelection, rows: readonly Graph2DPointRow[], initial: number | null) {
  return probe ? rows.findIndex(row => probe.objectId === objectId && probe.rowId === row.id &&
    probe.x === row.x && probe.y === row.y) : (initial ?? -1);
}

/** Require an exact row from the original table. Never snap a missing sample to its neighbour. */
export function profileCursor(document: Graph2DDocument, link: ProfileLink, revisionKey: string | null,
  store: Graph2DPointTableStore) {
  const { objectId } = document.selection;
  if (link.documentId !== document.identity.id || !objectId || !link.ids.includes(objectId)) return null;
  const objects = verifiedProfileObjects(document, link, revisionKey);
  if (!objects)
    return { error: "Source or series changed. Reopen the study to regenerate the profile." };
  const object = objects[link.ids.indexOf(objectId)];
  const rows = store.resolve(object.table);
  if (!rows || rows.length !== link.locations.length) return { error: "The original sample table is unavailable." };
  const index = profileRowIndex(document.selection, rows, link.initial);
  const selection = (i: number): Graph2DSelection | null => {
    const row = rows[i];
    return row && row.y !== null && link.locations[i] != null ?
      { objectId, probe: { objectId, rowId: row.id, x: row.x, y: row.y } } : null;
  };
  return { rows, selection, index, location: selection(index) ? link.locations[index] : null };
}

export function linkedProfileEvidence(document: Graph2DDocument, link: ProfileLink, revisionKey: string | null,
  store: Graph2DPointTableStore, gap: number | null) {
  const objects = verifiedProfileObjects(document, link, revisionKey);
  if (!objects) return null;
  const { objectId, probe } = document.selection;
  const chosen = objectId ? link.ids.indexOf(objectId) : -1;
  if (chosen < 0) return null;
  const tables: (readonly Graph2DPointRow[])[] = [];
  for (const object of objects) {
    const rows = store.resolve(object.table);
    const first = tables[0];
    if (!rows || rows.length !== link.locations.length || (first && rows.some((row, i) =>
      row.id !== first[i].id || row.x !== first[i].x))) return null;
    tables.push(rows);
  }
  const rows = tables[chosen];
  const index = gap ?? profileRowIndex(document.selection, rows, link.initial);
  const row = rows[index];
  const selection = !row ? { kind: "none" as const, objectId, probe } : {
    kind: row.y === null || link.locations[index] === null ? "gap" as const : "exact" as const,
    objectId, rowId: row.id, x: row.x, y: row.y, location: row.y === null ? null : link.locations[index],
  };
  const reference = link.historical;
  const historical = reference && document.source.objects.find(object => object.id === reference.id);
  const historicalRows = reference && store.resolve(reference.table);
  if (reference && (!historical || historical.kind !== "point-series" || !historicalRows ||
      historical.table.checksum !== reference.table.checksum || historical.table.rowCount !== reference.table.rowCount)) return null;
  const evidence = {
    schema: "math3d.linked-study-evidence/v1" as const,
    origin: link,
    selection,
    series: objects.map(({ id, label, mode, table }, i) => ({ id, label, mode, table, rows: tables[i] })),
    ...(reference && historical?.kind === "point-series" && historicalRows && { historical: {
      id: historical.id, label: historical.label, mode: historical.mode, table: reference.table, rows: historicalRows,
    } }),
  };
  return { ...evidence, evidenceHash: structuralHash(evidence) };
}

export type LinkedProfileEvidence = Omit<NonNullable<ReturnType<typeof linkedProfileEvidence>>, "evidenceHash"> & { evidenceHash?: string };

export function linkedProfileEvidenceCsv(evidence: LinkedProfileEvidence) {
  const { origin, selection, series } = evidence;
  const header = ["source", "source_id", "source_revision", "revision_key", "profile_hash", "series_id", "series_label",
    "x_axis", "y_unit", "row_id", "x", "y", "source_location", "status", "selection"];
  const rows = series.flatMap(column => column.rows.map((row, i) => [
    origin.source, origin.sourceId, origin.sourceRevision, origin.revisionKey, origin.hash, column.id, column.label,
    origin.axes?.x ?? null, origin.axes?.yUnit ?? null, row.id, row.x, row.y, origin.locations[i],
    row.y === null ? "gap" : origin.locations[i] === null ? "unlinked-sample" : "sample",
    selection.kind !== "none" && selection.objectId === column.id && selection.rowId === row.id ? selection.kind : null,
  ]));
  const previous = evidence.historical;
  const source = origin.historical;
  const historical = previous && source ? previous.rows.map(row => [origin.source, source.sourceId, source.revision,
    source.previewFingerprint, origin.hash, previous.id, previous.label, origin.axes?.x ?? null, origin.axes?.yUnit ?? null,
    row.id, row.x, row.y, null, row.y === null ? "gap" : "historical-sample", null]) : [];
  return [header, ...rows, ...historical].map(row => row.map(graph2DPublicationCSVCell).join(",")).join("\r\n") + "\r\n";
}

/** Group child triangles by physical section and wall, excluding both annular caps. */
export function tubeWallProfile(route: RouteInfo, parents: readonly number[], mean: readonly (number | null)[],
  wall: "Outer" | "Inner", revisionKey: string, initial: number | null): LinkedProfile {
  const locations = route.samples.map((): number | null => null);
  const peak = route.samples.map((): number | null => null);
  if (parents.length !== mean.length) throw Error("Missing triangle correspondence.");
  parents.forEach((parent, i) => {
    if (route.station[parent] === undefined) throw Error("Triangle outside the source route.");
    const station = routeWallStation(route, parent);
    if (!station || station.wall !== wall) return;
    const j = station.index;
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
