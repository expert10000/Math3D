import { describe, expect, it } from "vitest";
import { analyzeCurveDifferentialGeometry, buildArcLengthTable } from "@math3d/core";
import { analysisResultKey } from "../analysis/resultStore";
import { adaptCurveDefinition, createCurveAnalysisResultStore } from "./infrastructure";
import { curveFromSceneDefinition } from "./curveScene";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";
import {
  CURVE_ANALYSIS_PRESETS,
  applyCurveAnalysisPreset,
  beginCurveAnalysisPreset,
  compareCurveResultCards,
  createCurveResultExportManifest,
  createCurveResultLifecycleState,
  curveDistanceTangentSeries,
  curveResultToCsv,
  curveResultToJson,
  curveResultToSvg,
  deriveCurveResultCards,
  deriveCurveResultPresentation,
  reconcileCurveResultLifecycle,
  removeCurveResult,
  saveCurveResultReference,
  setCurveComparisonSelection,
  updateCurveResultLayer,
} from "./resultLifecycle";

const definition = (revision = 3) => adaptCurveDefinition({
  id: "circle", revision, label: "Unit circle", representation: "parametric", dimension: 2,
  domain: { parameter: "t", min: 0, max: Math.PI * 2, closed: true, periodic: true },
  expressions: { x: "cos(t)", y: "sin(t)" }, sampling: { strategy: "adaptive", tolerance: 1e-4 },
  units: { position: "m", parameter: "rad", angle: "rad" }, derivatives: { first: "exact", second: "exact", third: "exact", arcLength: "closed-form" },
});
const points = Array.from({ length: 33 }, (_, index) => { const angle = index / 32 * Math.PI * 2; return { x: Math.cos(angle), y: Math.sin(angle), z: 0 }; });
const circle = curveFromSceneDefinition(definition());
const distanceTable = buildArcLengthTable(circle);
const differential = analyzeCurveDifferentialGeometry(circle, { arcLengthTable: distanceTable });
const distanceSpeed = curveDistanceTangentSeries(differential, distanceTable);

describe("Curve scientific result lifecycle", () => {
  it("keeps source selection separate from analysis-layer presets", () => {
    expect(CURVE_ANALYSIS_PRESETS.map((preset) => preset.id)).toEqual(["curvature-lab", "frenet-evidence", "bishop-stable-frame", "planar-inflection-map", "spline-continuity", "tube-preparation", "distance-tangent"]);
    expect(CURVE_ANALYSIS_PRESETS.every((preset) => preset.layers.length > 0)).toBe(true);
    expect(CURVE_ANALYSIS_PRESETS.some((preset) => preset.id.includes("circle"))).toBe(false);
  });

  it("publishes typed cards into the canonical result store with full scientific metadata", () => {
    const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "curvature-lab");
    const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(), definition: definition(), points, token: begun.activePreset!.token, now: 100 });
    expect(applied.accepted).toBe(true);
    expect(applied.resultKeys).toHaveLength(2);
    const cards = deriveCurveResultCards(applied.store, definition(), applied.state);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({ state: "ready", method: "numerical-derivatives", units: { position: "m" }, backend: "Math3D Curve Core", computeTimeMs: 0, layer: { visible: true } });
    expect(cards[0].statistics?.validCount).toBeGreaterThan(0);
    expect(cards[0].uncertainty).toMatchObject({ kind: "unknown", absolute: null });
    expect(cards[0].uncertainty?.note).toMatch(/sampling tolerance is not a proven/);
    expect(cards[0].dependencies).toHaveLength(1);
  });

  it("maps every preset to real plot and viewport evidence", () => {
    const expected = {
      "curvature-lab": { plots: ["curvature", "sampling-error"], viewport: ["curvature-comb", "evolute", "diagnostics"] },
      "frenet-evidence": { plots: ["curvature", "torsion"], viewport: ["frenet-frame", "diagnostics"] },
      "bishop-stable-frame": { plots: ["curvature"], viewport: ["bishop-frame"] },
      "planar-inflection-map": { plots: ["curvature", "signed-curvature"], viewport: ["curvature-comb", "inflection-markers", "diagnostics"] },
      "spline-continuity": { plots: ["speed", "curvature"], viewport: ["control-structure"] },
      "tube-preparation": { plots: ["speed", "curvature", "torsion", "sampling-error"], viewport: ["bishop-frame", "samples", "tube-preview"] },
      "distance-tangent": { plots: ["speed"], viewport: ["tangent-vectors"] },
    } as const;
    for (const preset of CURVE_ANALYSIS_PRESETS) {
      const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), preset.id);
      const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(), definition: definition(), points, distanceSpeed, now: 100 });
      const presentation = deriveCurveResultPresentation(deriveCurveResultCards(applied.store, definition(), applied.state), definition());
      expect(presentation.plotKeys, preset.id).toEqual(expected[preset.id].plots);
      expect(presentation.viewportEvidence, preset.id).toEqual(expected[preset.id].viewport);
    }
  });

  it("uses differential speed in the distance preset and refuses missing or stale data", () => {
    expect(curveDistanceTangentSeries(differential, { ...distanceTable, totalLength: 0 })).toBeNull();
    expect(curveDistanceTangentSeries(differential, { ...distanceTable, validMask: [1, 0] })).toBeNull();
    const state = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "distance-tangent");
    const input = { state, store: createCurveAnalysisResultStore(), definition: definition(), points };
    expect(applyCurveAnalysisPreset(input).accepted).toBe(false);
    expect(applyCurveAnalysisPreset({ ...input, definition: definition(4), distanceSpeed }).accepted).toBe(false);
    const applied = applyCurveAnalysisPreset({ ...input, distanceSpeed });
    const [card] = deriveCurveResultCards(applied.store, definition(), applied.state);
    expect(card).toMatchObject({ variant: "preset:distance-speed", valueUnit: "m / rad" });
    expect(card.statistics?.mean).toBeCloseTo(1, 5);
    expect(card.series?.value[0]).toBeCloseTo(1, 5);
  });

  it("removes hidden evidence and preserves only pinned current-revision evidence across presets", () => {
    let state = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "curvature-lab");
    let applied = applyCurveAnalysisPreset({ state, store: createCurveAnalysisResultStore(), definition: definition(), points, now: 100 });
    const curvatureKey = applied.resultKeys[0], qualityKey = applied.resultKeys[1];
    state = updateCurveResultLayer(applied.state, curvatureKey, "pin");
    state = updateCurveResultLayer(state, qualityKey, "hide");
    let presentation = deriveCurveResultPresentation(deriveCurveResultCards(applied.store, definition(), state), definition());
    expect(presentation.plotKeys).toEqual(["curvature"]); expect(presentation.viewportEvidence).toEqual(["curvature-comb", "evolute"]);
    state = beginCurveAnalysisPreset(state, definition(), "bishop-stable-frame");
    applied = applyCurveAnalysisPreset({ state, store: applied.store, definition: definition(), points, now: 200 });
    presentation = deriveCurveResultPresentation(deriveCurveResultCards(applied.store, definition(), applied.state), definition());
    expect(presentation.viewportEvidence).toEqual(["curvature-comb", "evolute", "bishop-frame"]);
    expect(presentation.pinnedResultKeys).toEqual([curvatureKey]);
    expect(deriveCurveResultPresentation(deriveCurveResultCards(applied.store, definition(4), reconcileCurveResultLifecycle(applied.state, definition(4))), definition(4)).resultKeys).toEqual([]);
  });

  it("handles independent display actions, persistence, comparison selection, and canonical removal", () => {
    const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "curvature-lab");
    const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(), definition: definition(), points, now: 100 });
    const key = applied.resultKeys[0];
    let state = updateCurveResultLayer(applied.state, key, "hide"); state = updateCurveResultLayer(state, key, "select"); state = updateCurveResultLayer(state, key, "frame"); state = updateCurveResultLayer(state, key, "pin"); state = updateCurveResultLayer(state, key, "save"); state = setCurveComparisonSelection(state, key);
    expect(state.layers[key]).toEqual({ visible: true, selected: true, framed: true, pinned: true, saved: true });
    expect(state.compareKeys).toEqual([key]);
    const card = deriveCurveResultCards(applied.store, definition(), state).find((candidate) => candidate.resultKey === key)!;
    const persisted = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(saveCurveResultReference(createCurveAnalysisWorkspaceDocument(), card)));
    expect(persisted.savedResults[0]).toMatchObject({ resultKey: key, visible: true, identity: { curveRevision: 3 } });
    const removed = removeCurveResult(applied.store, state, key);
    expect(removed.store.entries[key]).toBeUndefined(); expect(removed.store.history.some((record) => record.resultKey === key)).toBe(false); expect(removed.state.layers[key]).toBeUndefined();
  });

  it("rejects rapid preset races and marks preset orchestration stale when identity revisions change", () => {
    const first = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "curvature-lab");
    const second = beginCurveAnalysisPreset(first, definition(), "tube-preparation");
    expect(applyCurveAnalysisPreset({ state: second, store: createCurveAnalysisResultStore(), definition: definition(), points, token: first.activePreset!.token }).accepted).toBe(false);
    expect(applyCurveAnalysisPreset({ state: second, store: createCurveAnalysisResultStore(), definition: definition(), points, token: second.activePreset!.token }).accepted).toBe(true);
    expect(reconcileCurveResultLifecycle(second, definition(4)).activePreset?.state).toBe("stale");
  });

  it("exports reproducible JSON, CSV, and SVG manifests", () => {
    const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), "curvature-lab");
    const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(), definition: definition(), points, now: 200 });
    const card = deriveCurveResultCards(applied.store, definition(), applied.state)[0];
    const manifest = createCurveResultExportManifest(card, definition());
    expect(manifest).toMatchObject({ schema: "math3d.curve-result/v1", identity: { curveId: "circle", curveRevision: 3 }, definition: { representation: "parametric" }, sampling: { tolerance: 1e-4 }, method: "numerical-derivatives", software: { product: "Math3D", backend: "Math3D Curve Core" } });
    expect(curveResultToJson(card, definition())).toBe(curveResultToJson(card, definition()));
    expect(curveResultToCsv(card, definition())).toContain("# Math3D-Curve-Manifest:");
    expect(curveResultToCsv(card, definition())).not.toContain('"NaN"');
    expect(curveResultToCsv(card, definition()).split("\n")[3]).toContain(',"","false"');
    expect(curveResultToSvg(card, definition())).toContain("<metadata>{&quot;definition&quot;");
    const masked = { ...card, series: { ...card.series!, valid: card.series!.valid!.map((valid, index) =>
      index === 3 ? false : valid) } };
    const polylinePoints = (svg: string) => /<polyline[^>]+points="([^"]*)"/.exec(svg)![1]!.split(" ");
    expect(polylinePoints(curveResultToSvg(masked, definition()))).toHaveLength(
      polylinePoints(curveResultToSvg(card, definition())).length - 1);
    const historicalDefinition = definition(4);
    const withheld = JSON.parse(curveResultToJson(card, historicalDefinition));
    expect(withheld.publication).toMatchObject({ module: "curve",
      assessment: { status: "withheld", sourceStatus: "historical" }, summary: null });
    expect(withheld.manifest.definition).toBeNull();
    expect(withheld.series).toBeNull();
    expect(withheld.statistics).toBeNull();
    expect(curveResultToCsv(card, historicalDefinition)).not.toContain("parameter,value,valid\n\"0\"");
    expect(curveResultToSvg(card, historicalDefinition)).toContain('data-publication-status="withheld"');
    expect(curveResultToSvg(card, historicalDefinition)).toContain('points=""');
  });

  it("aligns comparisons over the common domain independent of sampling", () => {
    const make = (preset: "curvature-lab" | "planar-inflection-map", samplePoints: typeof points, now: number) => {
      const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition(), preset);
      const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(), definition: definition(), points: samplePoints, now });
      return deriveCurveResultCards(applied.store, definition(), applied.state).find((card) => card.series)!;
    };
    const comparison = compareCurveResultCards(make("curvature-lab", points, 1), make("planar-inflection-map", points.filter((_, index) => index % 2 === 0), 2), 17);
    expect(comparison.domain).toEqual([0, Math.PI * 2]); expect(comparison.samples.length).toBeGreaterThanOrEqual(14); // endpoint-adjacent values are intentionally invalid curvature estimates
    expect(comparison.maximumAbsoluteDelta).not.toBeNull(); expect(comparison.rmsDelta).not.toBeNull();
  });

  it("uses stable canonical result keys", () => {
    expect(analysisResultKey(definition().identity, "differential-geometry", "preset:curvature")).toBe("curve:circle@3:differential-geometry:preset:curvature");
  });
});
