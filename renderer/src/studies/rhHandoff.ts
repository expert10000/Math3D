import {
  applyGraph2DAuthoring, GRAPH2D_POINT_TABLE_MAX_ROWS, graph2DPointDomain, type Graph2DDocument, type Graph2DPointSeriesDraft,
  type Graph2DPointTableStore, type RHStudyResult,
} from "@math3d/core";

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
  const first = scene.source.objects.find(object => !document.source.objects.some(previous => previous.id === object.id));
  const probe = result.probe;
  const index = rows.findIndex(row => row.key === probe?.key);
  return {
    action: action.type,
    scene: first && probe?.sample.status === "ok" && index >= 0 ? { ...scene, selection: { objectId: first.id,
      probe: { objectId: first.id, x: probe.key, y: probe.sample.value.re, rowId: "row_" + (index + 1) } } } : scene,
  };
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
  let length = 0, location = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (b.x === probe.key) location = length;
  }
  return Number.isFinite(length) && length > 0 ? { points, length, fraction: location / length,
    n: probe.key, revision: result.revision, coordinates: "(n, Re, Im)" } : null;
}
