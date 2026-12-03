import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  editGraph2DProbes, graph2DPinnedProbeState,
  compareGraph2DProbes,
  projectGraph2DProbeMarkers, instantiateGraph2DPreset, getGraph2DPresetCatalog,
  parseGraph2DDocument, serializeGraph2DDocument, normalizeGraph2DDocument } from "@math3d/core";
import { Graph2DPointTableStore, sampleGraph2DScene } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
it("saved probe visibility is portable reversible display intent and coordinates are evaluated from source", () => {
  const original = instantiateGraph2DPreset(getGraph2DPresetCatalog().get("parabola-tangent")!, "pins").document;
  const adapter = new Graph2DCommandAdapter(original);
  adapter.commitSelection({ objectId: original.source.objects[0]!.id, probe: { objectId: original.source.objects[0]!.id, x: 1, y: 999 } });
  const pin = editGraph2DProbes(adapter.document(), { type: "pin", label: "A" }); expect(pin[0]!.y).toBe(1);
  const commit = (pinnedProbes: typeof pin) => { const d = adapter.document(); return adapter.commitScene({ source: d.source, selection: d.selection, display: { ...d.display, pinnedProbes } }, "pinned-probes"); };
  const pinned = commit(pin), hidden = commit(editGraph2DProbes(pinned, { type: "visibility", id: pin[0]!.id }));
  expect(hidden.identity).toEqual(original.identity); expect(hidden.requiredCapabilities).toContain("graph2d.probe-visibility.v1");
  expect(parseGraph2DDocument(serializeGraph2DDocument(hidden))).toEqual(hidden);
  expect(projectGraph2DProbeMarkers(hidden, { width: 800, height: 600 })).toEqual([]);
  expect(adapter.undo()!.display.pinnedProbes![0]!.visible).toBeUndefined(); expect(adapter.redo()).toEqual(hidden);
  expect(normalizeGraph2DDocument({ ...hidden, display: { ...hidden.display, pinnedProbes: [{ ...pin[0], visible: "false" }] } }).ok).toBe(false);
  expect(() => parseGraph2DDocument(JSON.stringify({ ...hidden, requiredCapabilities: pinned.requiredCapabilities }))).toThrow();
});
it("stale, forged, out-of-domain and non-positive log probes never produce marker evidence", () => {
  const d = instantiateGraph2DPreset(getGraph2DPresetCatalog().get("parabola-tangent")!, "safe-pins").document;
  const p = { id: "probe_1", label: "A", objectId: d.source.objects[0]!.id, x: 1, y: 1, sourceHash: d.identity.structuralHash };
  expect(graph2DPinnedProbeState(d, p)).toBe("current");
  for (const bad of [{ ...p, sourceHash: "old" }, { ...p, x: Infinity }, { ...p, y: 999 }, { ...p, x: 999 }])
    expect(projectGraph2DProbeMarkers({ ...d, display: { ...d.display, pinnedProbes: [bad] } }, { width: 300, height: 180 })).toEqual([]);
  expect(graph2DPinnedProbeState({ ...d, display: { ...d.display, viewport: { xMin: .1, xMax: 10, yMin: .1, yMax: 10, aspect: "free", xScale: "log10" } } }, { ...p, x: 0, y: 0 })).toBe("invalid");
  const pins = Array.from({ length: 8 }, (_, i) => ({ ...p, id: `probe_${i + 1}` }));
  const markers = projectGraph2DProbeMarkers({ ...d, display: { ...d.display, pinnedProbes: pins } }, { width: 160, height: 100 });
  for (const marker of markers) if (marker.label) { expect(marker.label.x).toBeGreaterThanOrEqual(0); expect(marker.label.x + marker.label.width).toBeLessThanOrEqual(160); expect(marker.label.y + 20).toBeLessThanOrEqual(100); }
});
it("pins source-evaluated parametric and polar points with a portable parameter", () => {
  for (const kind of ["parametric", "polar"] as const) {
    const bounds = { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true };
    const style = { color: "#7c3aed", lineWidth: 2, lineStyle: "solid" as const, visible: true };
    const created = applyGraph2DAuthoring(createEmptyGraph2DDocument(`pin-${kind}`), kind === "parametric" ?
      { type: "create-parametric", draft: { label: "Path", xExpression: "cos(t)", yExpression: "sin(t)", domain: bounds, style } } :
      { type: "create-polar", draft: { label: "Path", rExpression: "1", domain: bounds, style } });
    const adapter = new Graph2DCommandAdapter(createGraph2DDocument({ source: created.source,
      display: created.display, selection: created.selection, stableKey: `pin-${kind}` })),
      objectId = created.source.objects[0]!.id;
    adapter.commitSelection({ objectId, probe: { objectId, x: 999, y: 999, parameter: Math.PI / 2 } });
    const pins = editGraph2DProbes(adapter.document(), { type: "pin", label: "A" });
    expect(pins[0]?.x).toBeCloseTo(0, 9); expect(pins[0]?.y).toBeCloseTo(1, 9);
    expect(pins[0]?.parameter).toBeCloseTo(Math.PI / 2, 9);
    const before = adapter.document();
    expect(normalizeGraph2DDocument({ ...before, display: { ...before.display, pinnedProbes: pins },
      requiredCapabilities: [...before.requiredCapabilities, "graph2d.probes.v1", "graph2d.parameter-probes.v1"] }))
      .toMatchObject({ ok: true });
    const pinned = adapter.commitScene({ source: before.source, selection: before.selection,
      display: { ...before.display, pinnedProbes: pins } }, "pinned-probes");
    expect(pinned.requiredCapabilities).toContain("graph2d.parameter-probes.v1");
    expect(graph2DPinnedProbeState(pinned, pins[0]!)).toBe("current");
    expect(parseGraph2DDocument(serializeGraph2DDocument(pinned))).toEqual(pinned);
    expect(() => parseGraph2DDocument(JSON.stringify({ ...pinned, requiredCapabilities:
      pinned.requiredCapabilities.filter(capability => capability !== "graph2d.parameter-probes.v1") }))).toThrow();
    expect(graph2DPinnedProbeState(pinned, { ...pins[0]!, parameter: 0 })).toBe("invalid");
    const secondSelection = { objectId, probe: { objectId, x: 999, y: 999, parameter: Math.PI } };
    const second = editGraph2DProbes({ ...pinned, selection: secondSelection }, { type: "pin", label: "B" });
    expect(compareGraph2DProbes({ ...pinned, display: { ...pinned.display, pinnedProbes: second } }))
      .toContain(kind === "polar" ? "Δθ=" : "Δt=");
    expect(adapter.undo()!.display.pinnedProbes).toBeUndefined();
  }
});
it("pins a checked data row and an orbit position only with backing evidence", () => {
  const preset = instantiateGraph2DPreset(getGraph2DPresetCatalog().get("piecewise-data-gaps")!, "anchored-row");
  const object = preset.document.source.objects.find(item => item.kind === "point-series")!;
  const store = new Graph2DPointTableStore();
  store.publish(preset.sidecars.find(item => item.id === object.table.id)!.rows);
  const rows = store.resolve(object.table)!;
  const row = rows.find(item => item.y !== null)!;
  const context = { pointTables: { [object.table.id]: rows } };
  const target = { objectId: object.id, x: row.x + 100, y: row.y! + 100, rowId: row.id };
  const pins = editGraph2DProbes(preset.document, { type: "pin", label: "Measured", target }, context);
  expect(pins[0]).toMatchObject({ x: row.x, y: row.y, rowId: row.id });
  const adapter = new Graph2DCommandAdapter(preset.document);
  const saved = adapter.commitScene({ source: preset.document.source, selection: preset.document.selection,
    display: { ...preset.document.display, pinnedProbes: pins } }, "pinned-probes");
  expect(saved.requiredCapabilities).toContain("graph2d.anchored-probes.v1");
  expect(parseGraph2DDocument(serializeGraph2DDocument(saved))).toEqual(saved);
  expect(graph2DPinnedProbeState(saved, pins[0]!, context)).toBe("current");
  expect(graph2DPinnedProbeState(saved, pins[0]!)).toBe("unverified");
  expect(() => editGraph2DProbes(preset.document, { type: "pin", label: "Unverified", target })).toThrow();
  expect(graph2DPinnedProbeState(saved, { ...pins[0]!, y: row.y! + 1 }, context)).toBe("invalid");

  const phaseScene = applyGraph2DAuthoring(createEmptyGraph2DDocument("anchored-orbit"), { type: "create-phase-portrait", draft: {
    label: "Orbit", xDerivative: "y", yDerivative: "-x",
    domain: { min: -3, max: 3, includeMin: true, includeMax: true },
    yDomain: { min: -3, max: 3, includeMin: true, includeMax: true }, timeSpan: 5,
    seeds: [{ x: 0, y: 0 }, { x: 1, y: 0 }], style: { color: "#7c3aed", lineWidth: 2, lineStyle: "solid", visible: true },
  } });
  const phase = createGraph2DDocument({ source: phaseScene.source, display: phaseScene.display,
    selection: phaseScene.selection, stableKey: "anchored-orbit" });
  const series = sampleGraph2DScene({ document: phase, viewport: phase.display.viewport, width: 800, height: 500,
    interaction: false, pointTables: {} });
  const points = series.find(item => item.objectId === phase.source.objects[0]!.id)!.artifact.segments[0]!.points;
  const point = points[Math.floor(points.length / 2)]!;
  const orbitTarget = { objectId: phase.source.objects[0]!.id, x: point.x, y: point.y,
    parameter: point.parameter!, seedIndex: 1 };
  const orbitPins = editGraph2DProbes(phase, { type: "pin", label: "Orbit A", target: orbitTarget }, { series });
  const orbitSaved = new Graph2DCommandAdapter(phase).commitScene({ source: phase.source, selection: phase.selection,
    display: { ...phase.display, pinnedProbes: orbitPins } }, "pinned-probes");
  expect(graph2DPinnedProbeState(orbitSaved, orbitPins[0]!, { series })).toBe("current");
  expect(orbitPins[0]?.seedIndex).toBe(1);
  expect(graph2DPinnedProbeState(orbitSaved, orbitPins[0]!)).toBe("unverified");
  expect(parseGraph2DDocument(serializeGraph2DDocument(orbitSaved))).toEqual(orbitSaved);
});
it("keeps trajectory and time ODE pins tied to current integration evidence", () => {
  const bounds = { min: -2, max: 2, includeMin: true, includeMax: true };
  const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
  const empty = createEmptyGraph2DDocument("integrated-pins");
  const field = createGraph2DDocument({ ...applyGraph2DAuthoring(empty, { type: "create-slope-field", draft: {
    label: "Field", expression: "y", domain: bounds, yDomain: { ...bounds, min: -20, max: 20 }, style } }), stableKey: "pin-field" });
  const trajectory = createGraph2DDocument({ ...applyGraph2DAuthoring(field, { type: "create-trajectory", draft: {
    label: "Trajectory", sourceFieldId: "slope_field_1", seed: { x: 0, y: 1 }, style } }), stableKey: "pin-trajectory" });
  const ode = createGraph2DDocument({ ...applyGraph2DAuthoring(empty, { type: "create-time-ode", draft: {
    label: "Time ODE", expression: "x", domain: bounds, stateDomain: { ...bounds, min: -20, max: 20 }, seed: { t: 0, x: 1 }, style } }), stableKey: "pin-ode" });
  for (const document of [trajectory, ode]) {
    const object = document.source.objects.at(-1)!;
    const series = sampleGraph2DScene({ document, viewport: document.display.viewport, width: 800, height: 500, interaction: false });
    const point = series.find(s => s.objectId === object.id)!.artifact.segments.at(-1)!.points[2]!;
    const pins = editGraph2DProbes(document, { type: "pin", label: "Integrated A", target: { objectId: object.id,
      x: point.x, y: point.y, parameter: point.x } }, { series });
    const saved = new Graph2DCommandAdapter(document).commitScene({ source: document.source, selection: document.selection,
      display: { ...document.display, pinnedProbes: pins } }, "pinned-probes");
    expect(saved.requiredCapabilities).toContain("graph2d.integrated-probes.v1");
    expect(parseGraph2DDocument(serializeGraph2DDocument(saved))).toEqual(saved);
    expect(graph2DPinnedProbeState(saved, pins[0]!, { series })).toBe("current");
    expect(graph2DPinnedProbeState(saved, pins[0]!)).toBe("unverified");
    expect(graph2DPinnedProbeState(saved, { ...pins[0]!, y: 999 }, { series })).toBe("invalid");
    expect(graph2DPinnedProbeState(saved, { ...pins[0]!, sourceHash: "old" }, { series })).toBe("stale");
    expect(() => editGraph2DProbes(document, { type: "pin", label: "Bad", target: { objectId: object.id, x: 999, y: 999, parameter: 999 } }, { series })).toThrow();
  }
});
