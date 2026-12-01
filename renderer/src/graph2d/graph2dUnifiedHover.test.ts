import { describe, expect, it } from "vitest";
import { getGraph2DPresetCatalog, instantiateGraph2DPreset, sampleGraph2DScene } from "@math3d/core";
import { graph2DUnifiedHoverValues } from "./graph2dUnifiedHover";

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
});
