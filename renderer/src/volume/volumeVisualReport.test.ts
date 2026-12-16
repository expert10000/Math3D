import { describe, expect, it } from "vitest";
import { volumeConfusionMap, volumeFieldMaps, volumeMapColor, volumeReportMapsHtml } from "./volumeVisualReport";
import { volumeSliceFitDistance } from "./sliceCameraFit";

describe("portable Volume spatial previews", () => {
  it("samples all three actual grid planes in x-fastest order and honors the validity mask", () => {
    const data = Float32Array.from({ length: 24 }, (_, i) => i);
    const mask = new Uint8Array(24).fill(1); mask[14] = 0;
    const maps = volumeFieldMaps("g", "Gradient", data, [3, 2, 4], "u", mask);
    expect(maps.map(m => [m.width, m.height])).toEqual([[3, 2], [3, 4], [2, 4]]);
    expect(maps[0].values).toEqual([12, 13, null, 15, 16, 17]);
    expect(maps[1].values).toEqual([3, 4, 5, 9, 10, 11, 15, 16, 17, 21, 22, 23]);
    expect(maps[2].values).toEqual([1, 4, 7, 10, 13, 16, 19, 22]);
    expect(maps.every(m => m.range[0] === 0 && m.range[1] === 23)).toBe(true);
  });
  it("bounds previews, retains endpoints and omits unavailable or invalid fields", () => {
    const maps = volumeFieldMaps("d", "Difference", Float32Array.from({ length: 100 }, (_, i) => i - 30), [100, 1, 1], "u", null, true);
    expect(maps[0].width).toBe(32); expect(maps[0].values[0]).toBe(-30); expect(maps[0].values.at(-1)).toBe(69);
    expect(maps[0].range).toEqual([-69, 69]);
    expect(volumeFieldMaps("x", "x", [NaN], [1, 1, 1], "u")).toEqual([]);
    expect(volumeFieldMaps("x", "x", [1], [1, 2, 1], "u")).toEqual([]);
    expect(volumeFieldMaps("x", "x", [1], [1, 1, 1], "u", [0])).toEqual([]);
    expect(volumeMapColor(null, [0, 1], false)).toBe("#d8dee5");
    expect(volumeMapColor(0, [0, 0], true)).not.toContain("NaN");
  });
  it("aggregates large confusion matrices without losing background or any counts", () => {
    const confusion = Array.from({ length: 20 }, (_, i) => ({ labelA: i, labelB: 19 - i, count: i + 1 }));
    const map = volumeConfusionMap(confusion)!;
    expect(map.width).toBe(12); expect(map.columns).toContain("Other");
    expect(map.values.reduce<number>((sum, value) => sum + (value ?? 0), 0)).toBe(210);
    expect(volumeConfusionMap([{ labelA: 0, labelB: 1, count: -1 }])).toBeNull();
    const small = volumeConfusionMap([{ labelA: 0, labelB: 1, count: 4 }, { labelA: 1, labelB: 0, count: 2 }])!;
    expect(small.values).toEqual([0, 4, 2, 0]); expect(small.rows![0]).toContain("background");
  });
  it("exports accessible escaped legends, tooltips and exact matrix counts", () => {
    const maps = volumeFieldMaps("d", "<Difference>", [0, 1, 2, 3], [2, 2, 1], "<u>");
    const html = volumeReportMapsHtml(maps);
    expect(html).toContain("&lt;Difference&gt;"); expect(html).not.toContain("<Difference>");
    expect(html).toContain('role="img"'); expect(html).toContain("&lt;u&gt;");
    expect(volumeReportMapsHtml([volumeConfusionMap([{ labelA: 0, labelB: 1, count: 17 }])!])).toContain(">17</td>");
  });
  it.each([1e-170, 1e308])("retains finite diverging differences at scale %s in the report", offset => {
    const maps = volumeFieldMaps("difference", "Difference", Float64Array.of(-offset, offset), [2, 1, 1], "K", null, true);
    expect(maps[0].values).toEqual([-offset, offset]);
    expect(maps[0].range).toEqual([-offset, offset]);
    const html = volumeReportMapsHtml(maps);
    expect(html).toContain("rgb(37,92,161)");
    expect(html).toContain("rgb(185,49,67)");
    expect(html).toContain(offset.toExponential(4));
    expect(html).not.toMatch(/NaN|Infinity/);
  });
  it("keeps all change-mask states in the legend even for all-unpaired data", () => {
    const categories = [
      { value: 0, label: "Unchanged", color: "#167d80" },
      { value: 1, label: "Changed", color: "#ba6022" },
      { value: 2, label: "Unpaired", color: "#d8dee5" },
    ];
    const maps = volumeFieldMaps("change-mask", "Change mask", Uint8Array.of(2, 2, 2, 2), [2, 2, 1], "", null, false, categories);
    expect(maps[0]).toMatchObject({ values: [2, 2, 2, 2], range: [0, 2], categories });
    const html = volumeReportMapsHtml(maps);
    expect(html).toContain('<title>Unpaired</title>');
    expect(html).toContain('background:#ba6022"></i>Changed');
    expect(html).toContain('background:#167d80"></i>Unchanged');
  });
});

describe("responsive slice fitting", () => {
  it("contains anisotropic planes in wide and tall panes with a 12 percent border", () => {
    for (const aspect of [.4, 1, 2.5]) for (const [width, height] of [[2, 2], [8, 1], [1, 8]]) {
      const distance = volumeSliceFitDistance(width, height, aspect);
      const visibleHeight = 2 * distance * Math.tan(25 * Math.PI / 180);
      expect(visibleHeight / height).toBeGreaterThanOrEqual(1.1199);
      expect(visibleHeight * aspect / width).toBeGreaterThanOrEqual(1.1199);
      expect(Math.min(visibleHeight / height, visibleHeight * aspect / width)).toBeCloseTo(1.12);
    }
  });
});
