import { expect, it } from "vitest";
import { analyzeGraph2DTimeOdeEvents, applyGraph2DAuthoring, computeGraphReport, createEmptyGraph2DDocument, createGraph2DDocument,
  createGraph2DWorkspaceProject, createMath3DProject, graphReportPublicationHtml, parseMath3DProject, parseProjectGraphReport,
  serializeMath3DProject, upsertMath3DProjectGraphReport, validateGraphReportSettings, type GraphReportSettings } from "@math3d/core";
const bounds = (min: number, max: number) => ({ min, max, includeMin: true, includeMax: true });
const settings: GraphReportSettings = { min: -1, max: 1, tolerance: 1e-6, maxEvaluations: 12000,
  secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, samples: 3, fixedX: 0, eventLevel: 0 };
const scene = (expression = "1", stateBound = 2, min = -1, max = 1) => createGraph2DDocument({
  ...applyGraph2DAuthoring(createEmptyGraph2DDocument("ode-event-test"), { type: "create-time-ode", draft: {
    label: "Scalar solution", expression, domain: bounds(min, max), stateDomain: bounds(-stateBound, stateBound), seed: { t: 0, x: 0 },
    style: { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" } } }), stableKey: "ode-event-test" });
const search = (document = scene(), patch: Partial<Parameters<typeof analyzeGraph2DTimeOdeEvents>[0]> = {}) =>
  analyzeGraph2DTimeOdeEvents({ document, objectId: document.source.objects[0]!.id, interval: bounds(-1, 1), level: 0, ...patch });

it("counts the shared seed exactly once, filters direction in increasing time, and retains source identity", () => {
  const document = scene(), a = search(document);
  expect(a.status).toBe("complete"); expect(a.events).toHaveLength(1);
  expect(a.events[0]).toMatchObject({ t: 0, state: 0, direction: "rising", quality: "sample-hit" });
  expect(search(document, { direction: "rising" }).events).toEqual(a.events);
  expect(search(document, { direction: "falling" }).events).toHaveLength(0);
  expect(a.source.structuralHash).toBe(document.identity.structuralHash);
  expect(a.coveredInterval).toEqual({ min: -1, max: 1 }); expect(a.uncoveredIntervals).toEqual([]);
  expect(search(scene("-1")).events[0]).toMatchObject({ t: 0, direction: "falling" });
});
it("labels a one-sided seed at the authored time boundary without duplicating it", () => {
  const a = search(scene("1", 2, 0, 1), { interval: { min: 0, max: 1 } });
  expect(a.events).toHaveLength(1); expect(a.events[0]).toMatchObject({ t: 0, direction: "rising", quality: "one-sided" });
});
it("reports state/budget truncation as incomplete, and assesses coverage of the actual requested window", () => {
  const document = scene("1", .25), a = search(document, { level: .5 });
  expect(a.status).toBe("incomplete"); expect(a.events).toHaveLength(0);
  expect(a.backwardStop).toBe("state-boundary"); expect(a.forwardStop).toBe("state-boundary");
  expect(a.achievedInterval).toEqual({ min: -.25, max: .25 }); expect(a.uncoveredIntervals).toHaveLength(2);
  expect(a.publication.diagnostics.some(d => d.code === "uncovered-time")).toBe(true);
  const inside = search(document, { interval: { min: -.1, max: .1 } });
  expect(inside.status).toBe("complete"); expect(inside.events).toHaveLength(1);
  const budget = search(scene(), { maxEvaluations: 32 });
  expect(budget.status).toBe("incomplete"); expect(budget.evaluations).toBeLessThanOrEqual(32);
  expect([budget.backwardStop, budget.forwardStop]).toContain("sample-limit"); expect(budget.uncoveredIntervals.length).toBeGreaterThan(0);
});
it("locates both state bounds and publishes the upper bound as one rising endpoint event", () => {
  const document = scene("1", .25);
  const a = search(document, { level: .25, direction: "rising" });
  expect(a.stateBoundaries).toMatchObject([
    { t: -.25, state: -.25, bound: "min", integrationDirection: "backward", method: "rk4-bracket" },
    { t: .25, state: .25, bound: "max", integrationDirection: "forward", method: "rk4-bracket" },
  ]);
  for (const boundary of a.stateBoundaries) {
    expect(boundary.t).toBeGreaterThanOrEqual(boundary.bracket.min);
    expect(boundary.t).toBeLessThanOrEqual(boundary.bracket.max);
    expect(boundary.bracket.max - boundary.bracket.min).toBeLessThanOrEqual(1e-7);
  }
  expect(a.events).toEqual([{ t: .25, state: .25, direction: "rising", quality: "one-sided",
    stateBoundary: "max", bracket: a.stateBoundaries[1]!.bracket }]);
  expect(a.coveredInterval).toEqual({ min: -.25, max: .25 });
  expect(a.uncoveredIntervals).toEqual([{ min: -1, max: -.25 }, { min: .25, max: 1 }]);
  expect(a.status).toBe("incomplete");
  expect(search(document, { level: .25, direction: "falling" }).events).toEqual([]);
  expect(search(document, { level: -.25 }).events).toMatchObject([{ direction: "rising", stateBoundary: "min" }]);
  expect(a.publication.summary.stateBoundaries).toEqual(a.stateBoundaries);
});

it("checks nonlinear exits, reuses accepted hits, and withholds an unfinished boundary refinement", () => {
  const nonlinear = search(scene("1+2*t", .3, 0), { interval: { min: 0, max: 1 }, level: .3 });
  const expected = (Math.sqrt(2.2) - 1) / 2;
  expect(nonlinear.events).toHaveLength(1);
  expect(Math.abs(nonlinear.events[0]!.t - expected)).toBeLessThan(1e-6);
  expect(nonlinear.stateBoundaries[0]?.state).toBe(.3);

  const aligned = search(scene("1", .234375), { level: .234375 });
  expect(aligned.stateBoundaries[1]).toMatchObject({ t: .234375, method: "accepted-hit" });
  expect(aligned.events).toMatchObject([{ t: .234375, stateBoundary: "max" }]);
  expect(aligned.segments[1]?.points.filter(p => p.x === .234375)).toHaveLength(1);

  const exhausted = search(scene("1", .25), { level: .25, maxEvaluations: 240 });
  expect(exhausted.evaluations).toBe(240);
  expect(exhausted.backwardStop).toBe("sample-limit");
  expect(exhausted.forwardStop).toBe("sample-limit");
  expect(exhausted.achievedInterval).toEqual({ min: -.234375, max: .234375 });
  expect(exhausted.stateBoundaries).toEqual([]);
  expect(exhausted.events).toEqual([]);
});
it("keeps events sorted, publishes bracket widths, and marks a capped event table incomplete", () => {
  const document = scene("cos(t)", 2, -7, 7), a = search(document, { interval: { min: -7, max: 7 } });
  expect(a.events.length).toBeGreaterThanOrEqual(5);
  expect(a.events.map(e => e.t)).toEqual(a.events.map(e => e.t).sort((x, y) => x - y));
  expect(a.events.every(e => e.bracket.min <= e.t && e.bracket.max >= e.t)).toBe(true);
  expect(a.events.filter(e => e.t === 0)).toHaveLength(1);
  const capped = search(document, { interval: { min: -7, max: 7 }, maxEvents: 1 });
  expect(capped.status).toBe("incomplete"); expect(capped.eventLimitReached).toBe(true); expect(capped.events).toHaveLength(1);
  expect(capped.publication.diagnostics.some(d => d.code === "event-limit")).toBe(true);
});
it("does not invent directional crossings for tangencies or constant-level intervals", () => {
  const tangent = search(scene("2*t")); expect(tangent.events).toHaveLength(0);
  expect(tangent.publication.summary.tangentialContacts).toBe(1);
  const plateau = search(scene("0")); expect(plateau.status).toBe("incomplete"); expect(plateau.events).toHaveLength(0);
  expect(plateau.nonIsolatedLevelIntervals).toEqual([{ min: -1, max: 1 }]);
});
it("retains no-overlap/outside-domain coverage and rejects invalid search controls", () => {
  const document = scene(), absent = search(document, { interval: { min: 2, max: 3 } });
  expect(absent.status).toBe("unsupported"); expect(absent.evaluations).toBe(0); expect(absent.achievedInterval).toBeNull();
  expect(absent.publication.status).toBe("unsupported");
  expect(search(document, { interval: { min: -2, max: 2 } }).status).toBe("incomplete");
  for (const patch of [{ level: Infinity }, { direction: "invalid" as "both" }, { maxEvaluations: 12001 }, { maxEvents: 129 }, { interval: { min: 1, max: 0 } }])
    expect(() => search(document, patch)).toThrow();
  expect(() => validateGraphReportSettings({ ...settings, eventDirection: "invalid" as "both" })).toThrow();
});
it("saves and exports the same unique trajectory, direction, coverage and source as the report", () => {
  const document = scene("1", .25), objectId = document.source.objects[0]!.id, result = computeGraphReport(document, objectId, "ode", settings);
  const crossings = result.rows.filter(row => row[0] === "Crossing estimate");
  expect(crossings).toHaveLength(1); expect(crossings[0]!.slice(0, 5)).toEqual(["Crossing estimate", 1, 0, 0, 0]); expect(crossings[0]![6]).toBe("rising");
  expect(result.publication?.publication.summary.requestedInterval).toEqual({ min: -1, max: 1 });
  const snapshot = parseProjectGraphReport({ format: "math3d.graph-report.v1", id: "ode-events", name: "Unique scalar events", createdAt: 1,
    source: document.identity, settings, plan: { scope: "selected", objectIds: [objectId], operations: ["ode"] }, results: [result], figure: null,
    units: { x: "s", y: "m" }, layout: { title: "Scalar events", annotation: "", orientation: "portrait", resultIds: [result.id] } });
  const project = upsertMath3DProjectGraphReport(createMath3DProject(createGraph2DWorkspaceProject(document), { stableKey: "ode-project", title: "Events" }), snapshot);
  expect(parseMath3DProject(serializeMath3DProject(project)).graphReports?.[0]).toEqual(snapshot);
  const html = graphReportPublicationHtml(snapshot);
  expect(html).toContain("rising"); expect(html).toContain("Requested t [-1, 1]");
  expect(html).toContain("achieved t [-0.25, 0.25]"); expect(html).toContain(document.identity.structuralHash);
  expect(html).toContain("State boundary estimate");
  expect(html).toContain("Upper state bound · rk4-bracket · bracket t [0.25,");
  expect(result.targets[2]?.point).toEqual({ x: .25, y: .25 });
  const falling = computeGraphReport(document, objectId, "ode", { ...settings, eventDirection: "falling" });
  expect(falling.rows.filter(row => row[0] === "Crossing estimate")).toHaveLength(0);
  expect(falling.id).not.toBe(result.id);
  expect(graphReportPublicationHtml({ ...snapshot, settings: falling.settings, results: [falling], layout: { ...snapshot.layout, resultIds: [falling.id] } })).toContain("Crossing filter: falling");
});
