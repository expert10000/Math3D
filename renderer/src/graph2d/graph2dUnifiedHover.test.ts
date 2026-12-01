import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, getGraph2DPresetCatalog,
  graph2DWorldToScreen, instantiateGraph2DPreset, sampleGraph2DScene } from "@math3d/core";
import { graph2DNearbyPhaseOrbits, graph2DPhaseHoverPaths, graph2DUnifiedHoverValues } from "./graph2dUnifiedHover";

const sampled = (id: string) => {
  const { document, sidecars } = instantiateGraph2DPreset(getGraph2DPresetCatalog().get(id)!, `hover-${id}`);
  const series = sampleGraph2DScene({ document, viewport: document.display.viewport,
    width: 800, height: 500, interaction: false,
    pointTables: Object.fromEntries(sidecars.map(sidecar => [sidecar.id, sidecar.rows])) });
  return { document, series };
};

describe("unified Graph hover", () => {
  it("reports only visible, sampled x-valued curves at the shared x coordinate", () => {
    const { document, series } = sampled("sine-cosine");
    const values = graph2DUnifiedHoverValues(document, series, 0);
    expect(values.map(value => value.label)).toEqual(["Sine", "Cosine"]);
    expect(values[0]!.y).toBeCloseTo(0, 3);
    expect(values[1]!.y).toBeCloseTo(1, 3);
    expect(graph2DUnifiedHoverValues({ ...document, display: { ...document.display,
      objects: document.display.objects.map((style, index) => index ? { ...style, visible: false } : style) } }, series, 0))
      .toHaveLength(1);
  });
  it("never interpolates across separate branches or outside a segment", () => {
    const { document, series } = sampled("reciprocal-pole");
    expect(graph2DUnifiedHoverValues(document, series, 0)).toEqual([]);
    expect(graph2DUnifiedHoverValues(document, series, 1)).toHaveLength(1);
    expect(graph2DUnifiedHoverValues(document, series, Number.NaN)).toEqual([]);
  });
  it("inspects a visible phase orbit by screen proximity without treating it as an x-valued curve", () => {
    const source = sampled("sine-cosine").document;
    const document = applyGraph2DAuthoring(source, { type: "create-phase-portrait", draft: {
      label: "Phase portrait", xDerivative: "y", yDerivative: "-x",
      domain: { min: -4, max: 4, includeMin: true, includeMax: true },
      yDomain: { min: -4, max: 4, includeMin: true, includeMax: true },
      timeSpan: 2 * Math.PI, seeds: [{ x: 1, y: 0 }],
      style: { color: "#7c3aed", lineWidth: 2, lineStyle: "solid", visible: true },
    } });
    const size = { width: 800, height: 500 };
    const series = sampleGraph2DScene({ document, viewport: document.display.viewport,
      width: size.width, height: size.height, interaction: false, pointTables: {} });
    const paths = graph2DPhaseHoverPaths(document, series, document.display.viewport, size);
    expect(paths.length).toBeGreaterThan(0);
    const seedScreen = graph2DWorldToScreen(document.display.viewport, size, { x: 1, y: 0 });
    const nearby = graph2DNearbyPhaseOrbits(paths, seedScreen);
    expect(nearby[0]?.label).toBe("Phase portrait");
    expect(nearby[0]?.x).toBeCloseTo(1, 2);
    expect(nearby[0]?.y).toBeCloseTo(0, 2);
    expect(graph2DNearbyPhaseOrbits(paths, { x: -100, y: -100 })).toEqual([]);
    expect(graph2DUnifiedHoverValues(document, series, 1).map(value => value.label)).toEqual(["Sine", "Cosine"]);
    const hidden = { ...document, display: { ...document.display, objects: document.display.objects.map(style =>
      style.objectId === nearby[0]?.objectId ? { ...style, visible: false } : style) } };
    expect(graph2DPhaseHoverPaths(hidden, series, hidden.display.viewport, size)).toEqual([]);
  });
});
