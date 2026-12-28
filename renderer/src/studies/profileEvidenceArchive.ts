import { Graph2DPointTableStore, structuralHash, validGraph2DStudyProfileOrigin, validPointTableReference,
  type Graph2DPointRow } from "@math3d/core";
import type { LinkedProfileEvidence } from "./studyProfile";

export const MAX_PROFILE_EVIDENCE_BYTES = 6 * 1024 * 1024;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function readProfileEvidence(raw: string): LinkedProfileEvidence {
  if (new TextEncoder().encode(raw).byteLength > MAX_PROFILE_EVIDENCE_BYTES) throw Error("Profile evidence exceeds 6 MiB.");
  const parsed: unknown = JSON.parse(raw);
  if (!record(parsed) || parsed.schema !== "math3d.linked-study-evidence/v1" || !record(parsed.origin) ||
      !Array.isArray(parsed.series) || !parsed.series.length || parsed.series.length > 2 || !record(parsed.selection))
    throw Error("Choose a linked Graph profile evidence file.");
  const { evidenceHash, ...content } = parsed;
  if (evidenceHash !== undefined && evidenceHash !== structuralHash(content)) throw Error("The profile evidence checksum does not match.");
  const { origin, series, selection, historical } = parsed;
  const first = series[0];
  if (!record(first) || typeof first.id !== "string" || !validPointTableReference(first.table) ||
      !validGraph2DStudyProfileOrigin(origin, first.id, first.table.rowCount) || origin.ids.length !== series.length)
    throw Error("The profile source metadata is invalid.");
  const tables = new Graph2DPointTableStore();
  const verifyColumn = (column: unknown, id: string, count: number) => {
    if (!record(column) || column.id !== id || typeof column.label !== "string" || !column.label.trim() ||
        column.label.length > 160 || !["points", "line"].some(mode => column.mode === mode) ||
        !validPointTableReference(column.table) || !Array.isArray(column.rows) || column.rows.length !== count ||
        !column.rows.every(row => record(row) && Object.keys(row).length === 3 && typeof row.id === "string" &&
          finite(row.x) && (row.y === null || finite(row.y)))) throw Error("A profile table or its rows are invalid.");
    const table = tables.publish(column.rows as Graph2DPointRow[]);
    if (table.checksum !== column.table.checksum || table.rowCount !== column.table.rowCount)
      throw Error("A profile table checksum or row count does not match.");
    return { table, rows: column.rows as Graph2DPointRow[] };
  };
  const verified = series.map((column, i) => verifyColumn(column, origin.ids[i], origin.locations.length).rows);
  if (origin.historical) {
    const reference = origin.historical;
    if (!historical || typeof evidenceHash !== "string") throw Error("The checked historical comparison is missing.");
    const { rows, table } = verifyColumn(historical, reference.id, reference.table.rowCount);
    if (table.checksum !== reference.table.checksum || rows.some((row, i) => row.x < 0 ||
      (row.y !== null && row.y < 0) || (i > 0 && row.x <= rows[i - 1].x))) {
      throw Error("The historical comparison does not match its saved route table.");
    }
  } else if (historical !== undefined) throw Error("The historical comparison source metadata is missing.");
  if (verified.some(rows => rows.some((row, i) => row.id !== verified[0][i].id || row.x !== verified[0][i].x)))
    throw Error("The profile series use different station coordinates.");
  const chosen = typeof selection.objectId === "string" ? origin.ids.indexOf(selection.objectId) : -1;
  if (chosen < 0) throw Error("The selected Graph series is missing.");
  if (selection.kind !== "none") {
    const index = verified[chosen].findIndex(row => row.id === selection.rowId);
    const row = verified[chosen][index];
    const location = row?.y === null ? null : origin.locations[index];
    if (!row || row.x !== selection.x || row.y !== selection.y || location !== selection.location ||
        selection.kind !== (location === null ? "gap" : "exact")) throw Error("The selected Graph row does not match its saved station.");
  } else if (selection.probe !== null && (!record(selection.probe) || !finite(selection.probe.x) || !finite(selection.probe.y))) {
    throw Error("The saved Graph probe is invalid.");
  }
  // An imported packet remains a snapshot even when its recorded source is present.
  return parsed as LinkedProfileEvidence;
}
