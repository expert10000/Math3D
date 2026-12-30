import { expect, test } from "vitest";
import { createLorenzDynamicsLab, createComplexAnalysisDocument, createRHManifest, defaultRHStudy, evaluateRHStudy, reviseFieldExplorerWorkflow } from "@math3d/core";
import { complexAnalysisAdapter, fieldExplorerAdapter, scienceActivation, scienceJourneyHosts } from "./nativeScience";

test("the native science hosts preserve field identity and reject a stale RH checkpoint", () => {
  const field = createLorenzDynamicsLab();
  expect(scienceJourneyHosts.fieldExplorer(field)).toEqual(field);
  const state = defaultRHStudy("RH-S08");
  if (!state.field) throw Error("Missing field fixture.");
  const result = evaluateRHStudy(state);
  const delivery = { state: { ...state, field: state.field }, grid: result.field!, probe: result.probe!.sample,
    method: result.method, manifest: createRHManifest(state) };
  expect(scienceJourneyHosts.rhLaboratory(delivery)).toBe(delivery);
  expect(() => scienceJourneyHosts.rhLaboratory({ ...delivery,
    state: { ...delivery.state, sigma: "0.5625" } })).toThrow("no longer matches");
});

test("FEX commits a physical probe once, retaining native display and refusing superseded or changed work", async () => {
  let document = createLorenzDynamicsLab();
  const source = document.identity;
  const host = scienceActivation(fieldExplorerAdapter, () => ({ document }));
  const pick = { selectedLayer: "xy", probe: [1, 2, 3] } as const;
  const writes: typeof document[] = [];
  const publish = (plan: typeof document) => { writes.push(plan); };
  const first = host.activate(pick, async () => {}, publish);
  await host.activate(pick, async () => {}, publish);
  expect(await first).toBe(false);
  expect(writes).toHaveLength(1);
  expect(writes[0].identity).toEqual(source);
  expect(writes[0].workspace).toMatchObject({ ...pick, cameraPreset: document.workspace!.cameraPreset });
  await expect(host.activate(pick, async () => {
    document = reviseFieldExplorerWorkflow(document, { inspectorSection: "layer" });
  }, publish)).rejects.toThrow("changed");
  await expect(host.activate({ ...pick, probe: [200, 0, 1] }, async () => {}, publish)).rejects.toThrow();
  const canceled = host.activate(pick, async () => {}, publish);
  host.cancel();
  expect(await canceled).toBe(false);
  expect(writes).toHaveLength(1);
});

test("cancellation settles the activation while an obsolete readiness check is outstanding", async () => {
  const document = createLorenzDynamicsLab();
  const host = scienceActivation(fieldExplorerAdapter, () => ({ document }));
  let release: () => void = () => {};
  const promise = new Promise<void>(resolve => { release = resolve; });
  const result = host.activate({ selectedLayer: "xy", probe: [1, 2, 3] }, () => promise, () => {
    throw Error("Cancelled generation published.");
  });
  host.cancel();
  expect(await result).toBe(false);
  release();
});

test("RH retains the exact complex sheet, contour and domain exclusions without invoking a provider", () => {
  const document = createComplexAnalysisDocument({
    function: { sourceText: "log(z)", astVersion: 1, normalizedAst: { type: "call", name: "log",
      argument: { type: "variable", name: "z" } }, allowedVariables: ["z"] },
    domain: { re: { min: -3, max: 3 }, im: { min: -2, max: 2 }, exclusions: [{ re: 0, im: 0 }] },
    parameters: [], assumptions: [], sampling: { strategy: "adaptive-grid", columns: 96, rows: 80,
      maximumSamples: 20000, tolerance: 1e-8 },
    contours: [{ contourId: "circle", kind: "circle", points: [], center: { re: 0, im: 0 },
      radius: 1, innerRadius: null, closed: true, winding: 1 }],
    branchPolicy: { profile: "log", cut: { kind: "negative-real-axis", angleRadians: Math.PI, points: [] },
      includeInfinity: true, sheetCount: 4, activeSheet: 2 }, covering: null, mobius: null,
  });
  const pick = { point: { re: 1, im: 0 }, contourId: "circle", sheet: 2 };
  expect(complexAnalysisAdapter.prepare(document, pick)).toMatchObject({ ...pick, source: document.identity });
  for (const change of [{ sheet: 1 }, { contourId: "other" }, { point: { re: 0, im: 0 } }])
    expect(() => complexAnalysisAdapter.prepare(document, { ...pick, ...change })).toThrow();
});
