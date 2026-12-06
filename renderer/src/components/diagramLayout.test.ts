import { describe, expect, it } from "vitest";
import { layoutDiagramLabels } from "./diagramLayout";

describe("diagram label layout", () => {
  it("separates clustered and coincident labels without losing their anchors", () => {
    const anchors = Array.from({ length: 10 }, (_, i) => ({ x: 180 + i % 2, y: 150 + i % 3, width: i < 3 ? 32 : 28, height: i < 3 ? 46 : 36 }));
    const result = layoutDiagramLabels(anchors, { x: 20, y: 20, width: 320, height: 260 });
    for (const [i, a] of result.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(20); expect(a.x + a.width).toBeLessThanOrEqual(340);
      expect(a.y).toBeGreaterThanOrEqual(20); expect(a.y + a.height).toBeLessThanOrEqual(280);
      for (const b of result.slice(i + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
    }
    expect(layoutDiagramLabels(anchors, { x: 20, y: 20, width: 320, height: 260 })).toEqual(result);
  });
  it("keeps edge labels inside a narrow canvas", () => {
    const result = layoutDiagramLabels([{ x: 0, y: 0, width: 40, height: 26 }, { x: 160, y: 120, width: 30, height: 26 }], { x: 8, y: 8, width: 144, height: 104 });
    for (const label of result) {
      expect(label.x).toBeGreaterThanOrEqual(8); expect(label.x + label.width).toBeLessThanOrEqual(152);
      expect(label.y).toBeGreaterThanOrEqual(8); expect(label.y + label.height).toBeLessThanOrEqual(112);
    }
  });
});
