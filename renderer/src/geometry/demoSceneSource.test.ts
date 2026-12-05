import { describe, expect, it } from "vitest";
import { buildDemoPyramidConstruction } from "./demoScene";
import { parseDemoSceneSource, serializeDemoSceneSource } from "./demoSceneSource";

describe("demo scene source", () => {
  it("round trips the full stereometry scene", () => {
    const scene = buildDemoPyramidConstruction().scene;
    expect(serializeDemoSceneSource(parseDemoSceneSource(serializeDemoSceneSource(scene))))
      .toBe(serializeDemoSceneSource(scene));
  });

  it("rejects geometry that cannot be rendered", () => {
    expect(() => parseDemoSceneSource('{"points":[{"x":0,"y":0}]}')).toThrow("Invalid points");
    expect(() => parseDemoSceneSource('{"polyhedra":[{"faces":[{"vertices":[]}]}]}')).toThrow("Invalid polyhedra");
  });
});
