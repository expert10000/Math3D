import { GRAPH2D_MAX_PINNED_PROBES, type Graph2DDocument, type Graph2DPinnedProbe } from "./graph2dDocument";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { evaluateGraph2DParametric } from "./graph2dParametric";
import { evaluateGraph2DPolar } from "./graph2dPolar";
import type { Graph2DPhasePortraitArtifact } from "./graph2dPhasePortrait";
import { graph2DVerifiedPointTableReference, type Graph2DPointRow } from "./graph2dPointSeries";
import type { Graph2DSampledSeries } from "./graph2dSceneSampling";
import { graph2DWorldToScreen, type Graph2DScreenSize } from "./graph2dViewport";
export type Graph2DProbeTarget = Readonly<{ objectId: string; x: number; y: number;
  parameter?: number; rowId?: string; seedIndex?: number }>;
export type Graph2DProbeContext = Readonly<{ pointTables?: Readonly<Record<string, readonly Graph2DPointRow[] | null>>;
  series?: readonly Graph2DSampledSeries[] }>;
export type Graph2DProbeAction = { type: "pin"; label: string; target?: Graph2DProbeTarget } | { type: "delete" | "visibility"; id: string } |
  { type: "rename"; id: string; label: string } | { type: "reorder"; id: string; toIndex: number };
const close = (a: number, b: number) => Math.abs(a - b) <= 2e-3 * Math.max(1, Math.abs(a), Math.abs(b));
const phasePoint = (series: readonly Graph2DSampledSeries[] | undefined, objectId: string, seedIndex: number, t: number) => {
  const artifact = series?.find(item => item.objectId === objectId)?.artifact;
  if (!artifact || !("orbits" in artifact)) return null;
  const phase = artifact as Graph2DPhasePortraitArtifact;
  const segmentIndex = phase.orbits.filter(orbit => orbit.acceptedSteps > 0)
    .findIndex(orbit => orbit.seedIndex === seedIndex);
  const points = segmentIndex < 0 ? null : phase.segments[segmentIndex]?.points;
  if (!points?.length) return null;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!, b = points[i]!;
    if (a.parameter === undefined || b.parameter === undefined || t < a.parameter || t > b.parameter) continue;
    const f = b.parameter === a.parameter ? 0 : (t - a.parameter) / (b.parameter - a.parameter);
    return { x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y) };
  }
  return null;
};
const integratedPoint = (context: Graph2DProbeContext, objectId: string, x: number) => {
  const artifact = context.series?.find(item => item.objectId === objectId)?.artifact;
  if (!artifact || !("kind" in artifact) || !["trajectory", "time-ode"].includes(String(artifact.kind))) return null;
  for (const segment of artifact.segments) {
    const first = segment.points[0], last = segment.points.at(-1);
    if (!first || !last || x < first.x || x > last.x || x === first.x && segment.openStart || x === last.x && segment.openEnd) continue;
    for (let i = 1; i < segment.points.length; i++) {
      const a = segment.points[i - 1]!, b = segment.points[i]!;
      if (x < a.x || x > b.x || b.x <= a.x) continue;
      return { x, y: a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x), parameter: x };
    }
  }
  return null;
};
const checkedRow = (object: Extract<Graph2DDocument["source"]["objects"][number], { kind: "point-series" }>,
  rowId: string, context: Graph2DProbeContext) => {
  const rows = context.pointTables?.[object.table.id];
  const reference = rows && graph2DVerifiedPointTableReference(rows);
  if (!rows || !reference || reference.id !== object.table.id || reference.checksum !== object.table.checksum ||
      reference.rowCount !== object.table.rowCount) return null;
  const row = rows[Number(rowId.slice(4)) - 1];
  return row?.id === rowId && row.y !== null ? { x: row.x, y: row.y } : null;
};
export function editGraph2DProbes(document: Graph2DDocument, action: Graph2DProbeAction,
  context: Graph2DProbeContext = {}): readonly Graph2DPinnedProbe[] {
  const probes = [...document.display.pinnedProbes ?? []], label = "label" in action ? action.label.trim() : "";
  if ("label" in action && (!label || label.length > 80)) throw new TypeError("Use a probe label of 1–80 characters.");
  if (action.type === "pin") {
    const probe = (action.target ?? document.selection.probe) as Graph2DProbeTarget | null,
      object = document.source.objects.find(o => o.id === probe?.objectId);
    if (!probe || !object || !["explicit-cartesian", "parametric", "polar", "point-series", "phase-portrait", "trajectory", "time-ode"].includes(object.kind))
      throw new TypeError("Select a source-linked plotted point before pinning.");
    const variables = Object.fromEntries(document.source.variables.map(p => [p.name, p.value]));
    let point: { x: number; y: number; parameter?: number } | null = null;
    if (object.kind === "explicit-cartesian") {
      if (!Number.isFinite(probe.x) || probe.x < object.domain.min || probe.x > object.domain.max ||
        probe.x === object.domain.min && !object.domain.includeMin || probe.x === object.domain.max && !object.domain.includeMax)
        throw new TypeError("Probe is outside the authored domain.");
      const value = evaluateGraph2DExpression(object.expression.ast, { ...variables, x: probe.x });
      if (value.ok) point = { x: probe.x, y: value.value };
    } else if (probe.parameter !== undefined && (object.kind === "parametric" || object.kind === "polar")) {
      point = object.kind === "parametric" ? evaluateGraph2DParametric(object, variables, probe.parameter) :
        evaluateGraph2DPolar(object, variables, probe.parameter);
    } else if ((object.kind === "trajectory" || object.kind === "time-ode") && probe.parameter === probe.x) {
      const sampled = integratedPoint(context, object.id, probe.x);
      if (sampled && close(sampled.y, probe.y)) point = sampled;
    } else if (object.kind === "point-series" && probe.rowId) {
      point = checkedRow(object, probe.rowId, context);
    } else if (object.kind === "phase-portrait" && probe.seedIndex !== undefined && probe.parameter !== undefined &&
        Number.isInteger(probe.seedIndex) && probe.seedIndex >= 0 && probe.seedIndex < object.seeds.length &&
        Math.abs(probe.parameter) <= object.timeSpan) {
      const sampled = phasePoint(context.series, object.id, probe.seedIndex, probe.parameter);
      if (sampled && close(sampled.x, probe.x) && close(sampled.y, probe.y)) point = { ...sampled, parameter: probe.parameter };
    }
    if (!point) throw new TypeError("Probe is undefined in the current source or outside its parameter domain.");
    if (document.display.viewport.xScale === "log10" && point.x <= 0 ||
      document.display.viewport.yScale === "log10" && point.y <= 0)
      throw new TypeError("Probe is outside the visible logarithmic axes.");
    if (probes.length >= GRAPH2D_MAX_PINNED_PROBES) throw new TypeError(`At most ${GRAPH2D_MAX_PINNED_PROBES} probes may be saved.`);
    let serial = 1; while (probes.some(p => p.id === `probe_${serial}`)) serial++;
    probes.push({ id: `probe_${serial}`, label, objectId: object.id, x: point.x, y: point.y,
      ...(point.parameter === undefined ? {} : { parameter: point.parameter }),
      ...(object.kind === "point-series" ? { rowId: probe.rowId } : {}),
      ...(object.kind === "phase-portrait" ? { seedIndex: probe.seedIndex } : {}),
      sourceHash: document.identity.structuralHash });
  } else {
    const index = probes.findIndex(p => p.id === action.id);
    if (index < 0) throw new TypeError("Saved probe does not exist.");
    if (action.type === "delete") probes.splice(index, 1);
    if (action.type === "rename") probes[index] = { ...probes[index]!, label };
    if (action.type === "visibility") probes[index] = { ...probes[index]!, visible: probes[index]!.visible === false };
    if (action.type === "reorder") {
      if (!Number.isInteger(action.toIndex) || action.toIndex < 0 || action.toIndex >= probes.length) throw new TypeError("Invalid probe position.");
      probes.splice(action.toIndex, 0, probes.splice(index, 1)[0]!);
    }
  }
  return probes;
}
export function graph2DPinnedProbeState(document: Graph2DDocument, probe: Graph2DPinnedProbe,
  context: Graph2DProbeContext = {}): "current" | "stale" | "hidden" | "invalid" | "unverified" {
  if (probe.sourceHash !== document.identity.structuralHash) return "stale";
  const object = document.source.objects.find(o => o.id === probe.objectId);
  if (!object || !["explicit-cartesian", "parametric", "polar", "point-series", "phase-portrait", "trajectory", "time-ode"].includes(object.kind) ||
    !Number.isFinite(probe.x) || !Number.isFinite(probe.y) ||
    document.display.viewport.xScale === "log10" && probe.x <= 0 ||
    document.display.viewport.yScale === "log10" && probe.y <= 0) return "invalid";
  const variables = Object.fromEntries(document.source.variables.map(p => [p.name, p.value]));
  let point: { x: number; y: number } | null = null;
  if (object.kind === "explicit-cartesian") {
    if (probe.parameter !== undefined || probe.x < object.domain.min || probe.x > object.domain.max ||
      probe.x === object.domain.min && !object.domain.includeMin || probe.x === object.domain.max && !object.domain.includeMax)
      return "invalid";
    const value = evaluateGraph2DExpression(object.expression.ast, { ...variables, x: probe.x });
    if (value.ok) point = { x: probe.x, y: value.value };
  } else if ((object.kind === "parametric" || object.kind === "polar") && probe.parameter !== undefined)
    point = object.kind === "parametric" ? evaluateGraph2DParametric(object, variables, probe.parameter) :
      evaluateGraph2DPolar(object, variables, probe.parameter);
  else if ((object.kind === "trajectory" || object.kind === "time-ode") && probe.parameter === probe.x) {
    if (!context.series) return "unverified";
    point = integratedPoint(context, object.id, probe.x);
    if (!point) return "unverified";
  } else if (object.kind === "point-series" && probe.rowId) {
    if (!context.pointTables?.[object.table.id]) return "unverified";
    point = checkedRow(object, probe.rowId, context);
  } else if (object.kind === "phase-portrait" && probe.seedIndex !== undefined && probe.parameter !== undefined &&
      probe.seedIndex >= 0 && probe.seedIndex < object.seeds.length && Math.abs(probe.parameter) <= object.timeSpan) {
    if (!context.series) return "unverified";
    point = phasePoint(context.series, object.id, probe.seedIndex, probe.parameter);
    if (!point) return "unverified";
  }
  if (!point || !(["phase-portrait", "trajectory", "time-ode"].includes(object.kind) ? close(point.x, probe.x) && close(point.y, probe.y) :
    Math.abs(point.x - probe.x) <= 1e-10 * Math.max(1, Math.abs(point.x)) &&
    Math.abs(point.y - probe.y) <= 1e-10 * Math.max(1, Math.abs(point.y)))) return "invalid";
  return probe.visible === false || !document.display.objects.some(s => s.objectId === probe.objectId && s.visible) ? "hidden" : "current";
}
export function projectGraph2DProbeMarkers(document: Graph2DDocument, size: Graph2DScreenSize,
  context: Graph2DProbeContext = {}) {
  const occupied: { x: number; y: number; width: number }[] = [];
  return (document.display.pinnedProbes ?? []).flatMap(probe => {
    if (graph2DPinnedProbeState(document, probe, context) !== "current") return [];
    const point = graph2DWorldToScreen(document.display.viewport, size, probe);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > size.width || point.y < 0 || point.y > size.height) return [];
    const text = `${probe.label}: (${Number(probe.x.toPrecision(5))}, ${Number(probe.y.toPrecision(5))})`;
    const width = Math.min(Math.max(0, size.width - 8), text.length * 7 + 8);
    const x = Math.max(4, Math.min(size.width - width - 4, point.x + 9));
    let label: { x: number; y: number; width: number } | null = null;
    for (const offset of [-24, 10, -44, 30, -64, 50]) {
      const y = Math.max(4, Math.min(size.height - 20, point.y + offset));
      if (size.width < 80 || size.height < 24 || occupied.some(p => Math.abs(p.y - y) < 20 && x < p.x + p.width && x + width > p.x)) continue;
      label = { x, y, width }; occupied.push(label); break;
    }
    return [{ probe, point, text, label }];
  });
}
export function compareGraph2DProbes(document: Graph2DDocument, context: Graph2DProbeContext = {}, pair?: readonly [string, string]): string {
  const probes = document.display.pinnedProbes ?? [];
  const [a, b] = pair ? pair.map(id => probes.find(p => p.id === id)) : probes;
  if (!a || !b) return "Pin two probes to compare the first two in the list.";
  if (a.id === b.id) return "Choose two different saved probes.";
  if ([a, b].some(p => p.sourceHash !== document.identity.structuralHash)) return "Comparison unavailable: saved probes are stale. Delete and pin again.";
  if ([a, b].some(p => ["invalid", "unverified"].includes(graph2DPinnedProbeState(document, p, context))))
    return "Comparison unavailable: a saved coordinate is invalid or awaiting source verification.";
  const dx = b.x - a.x, dy = b.y - a.y;
  const sameParameterizedObject = a.objectId === b.objectId && a.parameter !== undefined && b.parameter !== undefined && a.seedIndex === b.seedIndex;
  const parameterKind = document.source.objects.find(object => object.id === a.objectId)?.kind;
  const parameterDelta = sameParameterizedObject ?
    `, Δ${parameterKind === "polar" ? "θ" : parameterKind === "trajectory" ? "x" : "t"}=${(b.parameter! - a.parameter!).toPrecision(6)}` : "";
  return `Δx=${dx.toPrecision(6)}, Δy=${dy.toPrecision(6)}, distance=${Math.hypot(dx, dy).toPrecision(6)}${parameterDelta}${dx === 0 ? ", slope undefined" : `, secant slope=${(dy / dx).toPrecision(6)}`}`;
}
