import { describe, expect, it } from "vitest";
import { analyzeFiniteSelfMap } from "./finiteSelfMap";
import { validateFiniteTopology } from "./finiteTopology";

const spherePoints = ["a", "b", "c", "d", "e", "f"];
const sphereTopology = validateFiniteTopology(6, [0, 16, 32, 48, 52, 56, 60, 61, 62, 63]);
const sphereMap = (images: number[]) => analyzeFiniteSelfMap(spherePoints, sphereTopology, images);

describe("finite self-maps", () => {
  it.each([
    { name: "identity", images: [0, 1, 2, 3, 4, 5], multiplier: "1" },
    { name: "reflection", images: [0, 1, 2, 3, 5, 4], multiplier: "-1" },
    { name: "constant", images: [4, 4, 4, 4, 4, 4], multiplier: "0" },
  ])("verifies the induced sphere chains for $name", ({ images, multiplier }) => {
    const result = sphereMap(images);
    if (result.kind !== "continuous" || result.action.kind !== "multiplier") throw new Error("Missing exact sphere action.");
    expect(result.action.multiplier).toBe(multiplier);
    expect(result.action.generator).toHaveLength(8);
    const expectedImage = multiplier === "0" ? [] : result.action.generator.map(({ vertices, coefficient }) => ({
      vertices, coefficient: (BigInt(multiplier) * BigInt(coefficient)).toString(),
    }));
    expect(result.action.image).toEqual(expectedImage);
  });

  it("reports the first order violation without attaching any homology result", () => {
    expect(sphereMap([4, 1, 2, 3, 0, 5])).toEqual({
      kind: "discontinuous", from: 0, to: 2, imageFrom: 4, imageTo: 2,
    });
  });

  it("descends through indistinguishable points and reports the trivial H₂", () => {
    const points = ["a", "b", "c"];
    expect(analyzeFiniteSelfMap(points, validateFiniteTopology(3, [0, 7]), [1, 2, 0])).toEqual({
      kind: "continuous", quotient: [{ points: 7, image: 7 }], action: { kind: "zero" },
    });
    const twoClasses = validateFiniteTopology(3, [0, 4, 7]);
    expect(analyzeFiniteSelfMap(points, twoClasses, [1, 0, 2])).toMatchObject({
      kind: "continuous", quotient: [{ points: 3, image: 3 }, { points: 4, image: 4 }], action: { kind: "zero" },
    });
    expect(analyzeFiniteSelfMap(points, twoClasses, [0, 2, 2])).toEqual({
      kind: "discontinuous", from: 1, to: 0, imageFrom: 2, imageTo: 0,
    });
  });

  it("withholds the action outside the dimension bound and rejects invalid input", () => {
    expect(analyzeFiniteSelfMap([], validateFiniteTopology(0, [0]), [])).toEqual({
      kind: "continuous", quotient: [], action: { kind: "zero" },
    });
    expect(analyzeFiniteSelfMap(["a", "b", "c", "d"], validateFiniteTopology(4, [0, 8, 12, 14, 15]), [0, 1, 2, 3]))
      .toMatchObject({ kind: "continuous", action: { kind: "unavailable" } });
    expect(analyzeFiniteSelfMap(["a", "b", "c"], validateFiniteTopology(3, [0, 1, 2, 7]), [0, 1, 2])).toMatchObject({ kind: "invalid" });
    for (const images of [[0, 1, 2], [0, 1, 2, 3, 4, 6], [0, 1, 2, 3, 4, 0.5]]) {
      expect(sphereMap(images)).toMatchObject({ kind: "invalid" });
    }
  });

  it("agrees with the open-preimage definition for every map on every three-point topology", () => {
    const points = ["a", "b", "c"];
    for (let family = 0; family < 256; family++) {
      const openSets = Array.from({ length: 8 }, (_, mask) => mask).filter((mask) => family & (1 << mask));
      const topology = validateFiniteTopology(points.length, openSets);
      if (!topology.valid) continue;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
        const images = [a, b, c];
        const continuous = openSets.every((set) => openSets.includes(images.reduce(
          (preimage, image, point) => preimage | ((set & (1 << image)) ? (1 << point) : 0), 0,
        )));
        expect(analyzeFiniteSelfMap(points, topology, images).kind).toBe(continuous ? "continuous" : "discontinuous");
      }
    }
  });
});
