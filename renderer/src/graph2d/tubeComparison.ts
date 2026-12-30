import { graph2DPointDomain, type Graph2DAuthoringAction, type Graph2DPointTableStore } from "@math3d/core";

export type TubeSeries = { ideal: number; clearances: number[]; length?: number; clearanceEvidence?: Readonly<{
  kind: "obstacles" | "plane"; status: "clear" | "contact" | "unresolved";
  firstKnownContact: number | null; lower: number | null;
  obstacles: readonly { id: string; revision: string; gap: number }[];
}> };
export type TubeMetric = "clearance" | "volume";

// Normalized distance allows corresponding sections of unequal paths to be compared.
export function tubeSeries(v: TubeSeries, metric: TubeMetric) {
  if (
    v.clearances.length !== 41 ||
    !v.clearances.every(Number.isFinite) ||
    !Number.isFinite(v.ideal) ||
    v.ideal <= 0
  )
    throw Error("Incomplete tube series.");
  return v.clearances.map((gap, i) => {
    const x = i / (v.clearances.length - 1);
    return { id: "row_" + (i + 1), x, y: metric === "volume" ? v.ideal * x : gap };
  });
}

export function tubeComparisonStation(lines: ReturnType<typeof tubeSeries>[], fraction: number) {
  const index = Math.max(0, Math.min(1, fraction)) * 40;
  const nearest = Math.round(index), exact = Math.abs(index - nearest) <= 1e-10;
  const low = exact ? nearest : Math.floor(index), high = exact ? nearest : low + 1;
  const weight = exact ? 0 : index - low;
  return { exact, nearest, values: lines.map(rows => rows[low].y * (1 - weight) + rows[high].y * weight) };
}
export function tubeComparisonAction(
  pair: [TubeSeries, TubeSeries],
  metric: TubeMetric,
  store: Graph2DPointTableStore,
): Graph2DAuthoringAction {
  const rows = pair.map((v) => tubeSeries(v, metric));
  const draft = (i: number) => ({
    label:
      "Tube " +
      (i ? "B" : "A") +
      " · " +
      (metric === "volume" ? "ideal cumulative volume (u³)" : "clearance (u)") +
      " · s/L",
    mode: "line" as const,
    domain: graph2DPointDomain(rows[i]),
    table: store.publish(rows[i]),
    style: {
      visible: true,
      color: i ? "#087e78" : "#c1571b",
      lineWidth: 2,
      lineStyle: i ? ("solid" as const) : ("dashed" as const),
    },
  });
  return { type: "create-point-series-pair", drafts: [draft(0), draft(1)] };
}

import { structuralHash, type Graph2DDocument } from "@math3d/core";
export type TubeLink = {
  documentId: string;
  ids: [string, string];
  graphHash: string;
  sourceHash: string;
  physicalHash?: string;
  metric: TubeMetric;
};
type Pair = [TubeSeries, TubeSeries];

export function readTubeLinks(data: unknown) {
  const out: Partial<Record<TubeMetric, TubeLink>> = {};
  for (const metric of ["volume", "clearance"] as const) {
    const link = (data as typeof out)?.[metric];
    if (
      !link ||
      link.metric !== metric ||
      typeof link.documentId !== "string" ||
      !link.documentId ||
      link.documentId.length > 200 ||
      !Array.isArray(link.ids) ||
      link.ids.length !== 2 ||
      new Set(link.ids).size !== 2 ||
      !link.ids.every((id) => typeof id === "string" && /^series_[0-9]{1,10}$/.test(id)) ||
      ![link.graphHash, link.sourceHash, ...(link.physicalHash === undefined ? [] : [link.physicalHash])].every(
        (h) => typeof h === "string" && /^sha256:[a-f0-9]{64}$/.test(h),
      )
    )
      continue;
    out[metric] = {
      documentId: link.documentId,
      metric,
      ids: [...link.ids],
      graphHash: link.graphHash,
      sourceHash: link.sourceHash,
      ...(link.physicalHash !== undefined && { physicalHash: link.physicalHash }),
    };
  }
  return out;
}
// Bind to both the definitions and display settings. A reused object ID alone
// is insufficient after deletion, undo or a branch in the graph history.
function graphHash(doc: Graph2DDocument, ids: TubeLink["ids"]) {
  const objects = ids.map((id) => doc.source.objects.find((o) => o.id === id));
  const styles = ids.map((id) => doc.display.objects.find((o) => o.objectId === id));
  if (objects.some((o) => o?.kind !== "point-series") || styles.some((s) => !s)) return null;
  return structuralHash({ objects, styles });
}
export function tubeBinding(doc: Graph2DDocument, link: TubeLink) {
  if (doc.identity.id !== link.documentId) return "missing";
  const hash = graphHash(doc, link.ids);
  return !hash ? "missing" : hash === link.graphHash ? "matched" : "edited";
}
export function tubeSourceHash(pair: Pair, metric: TubeMetric) {
  return structuralHash(pair.map((v) => tubeSeries(v, metric)));
}

export function tubePhysicalHash(pair: Pair, metric: TubeMetric) {
  if (!pair.every(variant => Number.isFinite(variant.length) && variant.length! > 0)) return null;
  return structuralHash(pair.map(({ length, clearanceEvidence: evidence }) => ({ length,
    ...(metric === "clearance" && evidence && { clearance: { kind: evidence.kind, status: evidence.status,
      firstKnownContact: evidence.firstKnownContact, lower: evidence.lower, obstacles: evidence.obstacles } }),
  })));
}
export function tubeLink(
  doc: Graph2DDocument,
  pair: Pair,
  metric: TubeMetric,
  previous?: TubeLink,
): TubeLink {
  const objects = doc.source.objects;
  const ids: TubeLink["ids"] = previous?.ids ?? [objects.at(-2)!.id, objects.at(-1)!.id];
  const hash = graphHash(doc, ids);
  if (!hash) throw Error("Graph pair was not created.");
  const physicalHash = tubePhysicalHash(pair, metric);
  return {
    documentId: doc.identity.id,
    ids,
    metric,
    graphHash: hash,
    sourceHash: tubeSourceHash(pair, metric),
    ...(physicalHash && { physicalHash }),
  };
}
export function refreshTubeAction(
  doc: Graph2DDocument,
  link: TubeLink,
  pair: Pair,
  store: Graph2DPointTableStore,
): Graph2DAuthoringAction {
  if (tubeBinding(doc, link) !== "matched")
    throw Error("The Graph pair changed. Plot a new pair to preserve edits.");
  const action = tubeComparisonAction(pair, link.metric, store);
  if (action.type !== "create-point-series-pair") throw Error("Expected two series.");
  return {
    type: "edit-point-series-pair",
    edits: [
      { objectId: link.ids[0], draft: action.drafts[0] },
      { objectId: link.ids[1], draft: action.drafts[1] },
    ],
  };
}
