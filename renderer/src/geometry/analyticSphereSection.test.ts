import { describe, expect, it } from "vitest";
import { measureAnalyticSphereSection } from "./analyticSphereSection";
import { createGeometryObject } from "./proceduralObjects";

const sphere = createGeometryObject("sphere", "analytic-source");
const ellipsoid = {
  ...sphere,
  transform: { position: { x: 3, y: -2, z: 5 }, rotation: { x: 0, y: 0, z: 90 }, scale: { x: 2, y: 1, z: 1 } },
};
const cut = { origin: { x: 3, y: -1, z: 5 }, normal: { x: 0, y: 1, z: 0 } };

describe("analytic sphere sections", () => {
  it("measures a translated and rotated ellipsoid regardless of tessellation", () => {
    const first = measureAnalyticSphereSection(ellipsoid, cut)!;
    expect(first.contact).toBe("section");
    expect(first.area).toBeCloseTo(3 * Math.PI / 4, 12);
    expect(first.positiveVolume).toBeCloseTo(5 * Math.PI / 12, 12);
    expect(first.negativeVolume).toBeCloseTo(9 * Math.PI / 4, 12);

    const fine = { ...ellipsoid, params: { ...ellipsoid.params, widthSegments: 128, heightSegments: 80 } };
    expect(measureAnalyticSphereSection(fine, cut)).toEqual(first);
    const reversed = measureAnalyticSphereSection(fine, { ...cut, normal: { x: 0, y: -2, z: 0 } })!;
    expect(reversed.area).toBeCloseTo(first.area, 12);
    expect(reversed.positiveVolume).toBeCloseTo(first.negativeVolume, 12);
    expect(reversed.negativeVolume).toBeCloseTo(first.positiveVolume, 12);
  });

  it("applies the area scale of an oblique central cut", () => {
    const withObliqueAxes = {
      ...ellipsoid, transform: { ...ellipsoid.transform, rotation: { x: 0, y: 0, z: 30 } },
    };
    const middle = measureAnalyticSphereSection(withObliqueAxes, {
      origin: ellipsoid.transform.position, normal: { x: 1, y: 0, z: 0 },
    })!;
    expect(middle.area).toBeCloseTo(4 * Math.PI / Math.sqrt(13), 12);
    expect(middle.positiveVolume).toBeCloseTo(4 * Math.PI / 3, 12);
    expect(middle.negativeVolume).toBeCloseTo(4 * Math.PI / 3, 12);
  });

  it("distinguishes tangency from separation and preserves a small cap", () => {
    for (const [y, contact] of [[0, "tangent"], [1, "separate"]] as const) {
      const result = measureAnalyticSphereSection(ellipsoid, { ...cut, origin: { ...cut.origin, y } })!;
      expect(result).toMatchObject({ contact, area: 0, positiveVolume: 0 });
      expect(result.negativeVolume).toBeCloseTo(8 * Math.PI / 3, 12);
    }
    const offset = 1 - 1e-8, capHeight = 1 - offset;
    const small = measureAnalyticSphereSection(sphere, { origin: { x: 0, y: offset, z: 0 }, normal: cut.normal })!;
    expect(small.contact).toBe("section");
    expect(small.positiveVolume / (Math.PI * capHeight ** 2)).toBeCloseTo(1 - capHeight / 3, 12);
  });

  it("rejects a point, another primitive, a degenerate scale and an invalid plane", () => {
    expect(measureAnalyticSphereSection({ ...sphere, params: { ...sphere.params, scenePoint: true } }, cut)).toBeNull();
    expect(measureAnalyticSphereSection(createGeometryObject("box", "box"), cut)).toBeNull();
    expect(measureAnalyticSphereSection({
      ...sphere, transform: { ...sphere.transform, scale: { x: 0, y: 1, z: 1 } },
    }, cut)).toBeNull();
    expect(measureAnalyticSphereSection(sphere, { ...cut, normal: { x: 0, y: 0, z: 0 } })).toBeNull();
  });
});
