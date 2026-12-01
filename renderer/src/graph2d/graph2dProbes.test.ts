import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  editGraph2DProbes, graph2DPinnedProbeState,
  compareGraph2DProbes,
  projectGraph2DProbeMarkers, instantiateGraph2DPreset, getGraph2DPresetCatalog,
  parseGraph2DDocument, serializeGraph2DDocument, normalizeGraph2DDocument } from "@math3d/core";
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
