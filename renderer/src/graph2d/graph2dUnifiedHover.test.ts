import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, getGraph2DPresetCatalog,
  graph2DWorldToScreen, instantiateGraph2DPreset, sampleGraph2DScene } from "@math3d/core";
import { graph2DNearbySpatialValues, graph2DSpatialHoverIndex, graph2DUnifiedHoverValues } from "./graph2dUnifiedHover";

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
      timeSpan: 2 * Math.PI, seeds: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      style: { color: "#7c3aed", lineWidth: 2, lineStyle: "solid", visible: true },
    } });
    const size = { width: 800, height: 500 };
    const series = sampleGraph2DScene({ document, viewport: document.display.viewport,
      width: size.width, height: size.height, interaction: false, pointTables: {} });
    const index = graph2DSpatialHoverIndex(document, series, document.display.viewport, size);
    expect(index.edges.length).toBeGreaterThan(0);
    const seedScreen = graph2DWorldToScreen(document.display.viewport, size, { x: 1, y: 0 });
    const nearby = graph2DNearbySpatialValues(index, seedScreen);
    expect(nearby[0]?.label).toBe("Phase portrait");
    expect(nearby[0]?.seedIndex).toBe(1);
    expect(nearby[0]?.x).toBeCloseTo(1, 2);
    expect(nearby[0]?.y).toBeCloseTo(0, 2);
    expect(graph2DNearbySpatialValues(index, { x: -100, y: -100 })).toEqual([]);
    expect(graph2DUnifiedHoverValues(document, series, 1).map(value => value.label)).toEqual(["Sine", "Cosine"]);
    const hidden = { ...document, display: { ...document.display, objects: document.display.objects.map(style =>
      style.objectId === nearby[0]?.objectId ? { ...style, visible: false } : style) } };
    expect(graph2DSpatialHoverIndex(hidden, series, hidden.display.viewport, size).edges).toEqual([]);
  });
  it("reports sampled parametric and polar positions with their own source parameters", () => {
    let document = createEmptyGraph2DDocument("path-hover");
    document = applyGraph2DAuthoring(document, { type: "create-parametric", draft: {
      label: "Loop", xExpression: "cos(t)", yExpression: "sin(t)",
      domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
    } });
    document = applyGraph2DAuthoring(document, { type: "create-polar", draft: {
      label: "Rose", rExpression: "2", domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: { color: "#be185d", lineWidth: 2, lineStyle: "solid", visible: true },
    } });
    const size = { width: 800, height: 500 }, viewport = document.display.viewport;
    const series = sampleGraph2DScene({ document, viewport, width: size.width, height: size.height,
      interaction: false, pointTables: {} });
    const index = graph2DSpatialHoverIndex(document, series, viewport, size);
    const loop = graph2DNearbySpatialValues(index, graph2DWorldToScreen(viewport, size, { x: 1, y: 0 }));
    expect(loop.find(value => value.label === "Loop")?.parameter).toBeCloseTo(0, 1);
    const rose = graph2DNearbySpatialValues(index, graph2DWorldToScreen(viewport, size, { x: 2, y: 0 }));
    expect(rose.find(value => value.label === "Rose")?.parameter).toBeCloseTo(0, 1);
    expect(graph2DNearbySpatialValues(index, { x: Number.NaN, y: 0 })).toEqual([]);
  });
  it("keeps distinct branches of one crossing curve available for direct choice", () => {
    const authored = applyGraph2DAuthoring(createEmptyGraph2DDocument("crossing-hover"), { type: "create-parametric", draft: {
      label: "Figure eight", xExpression: "sin(t)", yExpression: "sin(2*t)",
      domain: { min: -Math.PI, max: Math.PI, includeMin: true, includeMax: true },
      style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
    } });
    const document = authored, size = { width: 800, height: 500 };
    const series = sampleGraph2DScene({ document, viewport: document.display.viewport,
      width: size.width, height: size.height, interaction: false, pointTables: {} });
    const index = graph2DSpatialHoverIndex(document, series, document.display.viewport, size);
    const center = graph2DWorldToScreen(document.display.viewport, size, { x: 0, y: 0 });
    const candidates = graph2DNearbySpatialValues(index, center).filter(value => value.objectId === document.source.objects[0]!.id);
    expect(candidates.length).toBeGreaterThan(1);
    expect(Math.max(...candidates.map(value => value.parameter ?? 0)) -
      Math.min(...candidates.map(value => value.parameter ?? 0))).toBeGreaterThan(1);
  });
  it("keeps dense-scene pointer lookup local and responsive", () => {
    let document = createEmptyGraph2DDocument("dense-hover");
    for (let i = 0; i < 24; i += 1) document = applyGraph2DAuthoring(document,
      { type: "create-parametric", draft: { label: `Path ${i + 1}`,
        xExpression: "t", yExpression: `sin(t+${(i / 6).toFixed(3)})`,
        domain: { min: -8, max: 8, includeMin: true, includeMax: true },
        style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true } } });
    const size = { width: 1200, height: 800 }, viewport = document.display.viewport;
    const series = sampleGraph2DScene({ document, viewport, width: size.width, height: size.height,
      interaction: false, pointTables: {} });
    const index = graph2DSpatialHoverIndex(document, series, viewport, size);
    expect(index.edges.length).toBeGreaterThan(500);
    const localBucket = index.cells.get(`${Math.floor(600 / index.cellSize)}:${Math.floor(400 / index.cellSize)}`) ?? [];
    expect(localBucket.length + index.longEdges.length).toBeLessThan(index.edges.length / 5);
    const start = performance.now();
    for (let i = 0; i < 500; i += 1) graph2DNearbySpatialValues(index,
      { x: 100 + i * 2, y: 400 + 60 * Math.sin(i / 30) });
    expect(performance.now() - start).toBeLessThan(1500);
    const percentile = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length * .95)]!;
    const panFrameMs: number[] = [], hoverFrameMs: number[] = [];
    for (let i = 0; i < 16; i += 1) {
      const shift = Math.sin(i / 3) * .3, panned = { ...viewport, xMin: viewport.xMin + shift, xMax: viewport.xMax + shift };
      const frameStart = performance.now();
      const pannedIndex = graph2DSpatialHoverIndex(document, series, panned, size);
      panFrameMs.push(performance.now() - frameStart);
      for (let j = 0; j < 20; j += 1) {
        const hoverStart = performance.now();
        graph2DNearbySpatialValues(pannedIndex, { x: 120 + j * 45, y: 420 + 70 * Math.sin(j / 4) });
        hoverFrameMs.push(performance.now() - hoverStart);
      }
    }
    const panP95 = percentile(panFrameMs.slice(2)), hoverP95 = percentile(hoverFrameMs);
    console.info(`Graph dense interaction (24 paths): pan reindex p95 ${panP95.toFixed(2)} ms; local hover p95 ${hoverP95.toFixed(2)} ms`);
    expect(panP95).toBeLessThan(100);
    expect(hoverP95).toBeLessThan(16);
  });
});
