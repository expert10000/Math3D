import {
  applyGraph2DAuthoring, GRAPH2D_POINT_TABLE_MAX_ROWS, graph2DPointDomain, type Graph2DDocument, type Graph2DPointSeriesDraft,
  type Graph2DPointTableReference, type Graph2DPointTableStore, type RHStudyResult,
} from "@math3d/core";
import { curvePolylineSampleParameters } from "../curveAnalysis/curveRenderSamples";

type GraphBinding = Readonly<{ id: string; table: Graph2DPointTableReference }>;
type CurveStation = Readonly<{ n: number; fraction: number }>;

export function rhGraphHandoff(document: Graph2DDocument, result: RHStudyResult, store: Graph2DPointTableStore) {
  const rows = result.rows;
  if (!rows.length) throw Error("No computed Dirichlet rows are available.");
  if (rows.length > GRAPH2D_POINT_TABLE_MAX_ROWS) throw Error("Choose a displayed range of at most 10,000 rows for Graph.");
  const draft = (component: "re" | "im", color: string): Graph2DPointSeriesDraft => {
    const data = rows.map((row, i) => ({ id: "row_" + (i + 1), x: row.key,
      y: row.sample.status === "ok" ? row.sample.value[component] : null }));
    return { label: (component === "re" ? "Re" : "Im") + " · " + result.method,
      domain: graph2DPointDomain(data), mode: "points", table: store.publish(data),
      style: { lineWidth: 2, lineStyle: "solid", color, visible: true } };
  };
  const action = { type: "create-point-series-pair", drafts: [draft("re", "#2563aa"), draft("im", "#984422")] } as const;
  const scene = applyGraph2DAuthoring(document, action);
  const bindings = scene.source.objects.flatMap(object => object.kind === "point-series" &&
    !document.source.objects.some(previous => previous.id === object.id) ? [{ id: object.id, table: object.table }] : []);
  const first = bindings[0];
  const probe = result.probe;
  const index = rows.findIndex(row => row.key === probe?.key);
  return {
    action: action.type,
    bindings,
    scene: first && probe?.sample.status === "ok" && index >= 0 ? { ...scene, selection: { objectId: first.id,
      probe: { objectId: first.id, x: probe.key, y: probe.sample.value.re, rowId: "row_" + (index + 1) } } } : scene,
  };
}

export function rhGraphSelectedIndex(document: Graph2DDocument, bindings: readonly GraphBinding[], store: Graph2DPointTableStore) {
  const probe = document.selection.probe;
  const binding = bindings.find(item => item.id === document.selection.objectId);
  const object = document.source.objects.find(item => item.id === binding?.id);
  if (!binding || object?.kind !== "point-series" || object.table.checksum !== binding.table.checksum ||
      object.table.id !== binding.table.id || probe?.objectId !== binding.id || !probe.rowId) return null;
  const row = store.resolve(binding.table)?.find(item => item.id === probe.rowId);
  return row && row.x === probe.x && row.y === probe.y && Number.isSafeInteger(row.x) ? row.x : null;
}

export function rhGraphSelectionForIndex(document: Graph2DDocument, bindings: readonly GraphBinding[],
  store: Graph2DPointTableStore, index: number): Graph2DDocument["selection"] | null {
  const binding = bindings.find(item => item.id === document.selection.objectId);
  const object = document.source.objects.find(item => item.id === binding?.id);
  if (!binding || object?.kind !== "point-series" || object.table.checksum !== binding.table.checksum ||
      object.table.id !== binding.table.id || !Number.isSafeInteger(index)) return null;
  const row = store.resolve(binding.table)?.find(item => item.x === index);
  if (!row || row.y === null) return null;
  return { ...document.selection, probe: { objectId: binding.id, rowId: row.id, x: row.x, y: row.y } };
}

export function rhCurveSelectedIndex(stations: readonly CurveStation[], fraction: number) {
  const exact = stations.filter(item => item.fraction === fraction);
  return exact.length === 1 ? exact[0].n : null;
}

export function rhCurveHandoff(result: RHStudyResult) {
  const probe = result.probe;
  if (!probe || probe.sample.status !== "ok") return null;
  const rows = result.rows;
  const selected = rows.findIndex(row => row.key === probe.key);
  if (selected < 0) return null;
  let first = selected, last = selected;
  while (first > 0 && rows[first - 1].sample.status === "ok" && rows[first - 1].key + 1 === rows[first].key) first--;
  while (last + 1 < rows.length && rows[last + 1].sample.status === "ok" && rows[last].key + 1 === rows[last + 1].key) last++;
  if (last === first) return null;
  const points = rows.slice(first, last + 1).flatMap(row => row.sample.status === "ok"
    ? [{ x: row.key, y: row.sample.value.re, z: row.sample.value.im }] : []);
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  if (!Number.isFinite(length) || length <= 0) return null;
  const fractions = curvePolylineSampleParameters(points, false);
  const stations = points.map((point, index) => ({ n: point.x, fraction: fractions[index] }));
  return { points, length, fraction: fractions[selected - first], stations,
    n: probe.key, revision: result.revision, coordinates: "(n, Re, Im)" };
}

export type RHViewerLink = { viewer: "graphs"; bindings: readonly GraphBinding[] } |
  { viewer: "curves"; id: string; revision: string; stations: readonly CurveStation[] };
