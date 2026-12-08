import { describe, expect, it } from "vitest";
import { scriptDefinitionId, scriptLineObjectIds, warningObjectIds } from "./scriptSceneSelection";
import { constructionOutsideView, fitConstructionPoints } from "./sceneRunFit";
import { constructionSelection } from "./constructionSelection";

describe("scene/script selection", () => {
  const script = "# point fake\npoint A 0 1 0\npoint B 0 0 0\nline A B as AB\ncheck perpendicular AB AB";
  it("finds definitions and check references without selecting comment words", () => {
    expect(scriptDefinitionId("circumcircle A B C as Omega")).toBe("Omega");
    expect(scriptLineObjectIds(script, 2)).toEqual(["A"]);
    expect(scriptLineObjectIds(script, 4)).toEqual(["AB"]);
    expect(scriptLineObjectIds(script, 5)).toEqual(["AB"]);
    expect(scriptLineObjectIds(script, 1)).toEqual([]);
  });
  it("targets the actual points in an assumption warning", () => {
    expect(warningObjectIds("Restore the required order Q–A–C.", ["A", "B", "C", "Q", "O"])).toEqual(["Q", "A", "C"]);
    expect(warningObjectIds("Triangle ABC must be nondegenerate.", ["A", "B", "C"])).toEqual(["A", "B", "C"]);
    expect(warningObjectIds("unknown A_long", ["A"])).toEqual([]);
  });
  it("uses native point, line and circle geometry for selection highlights", () => {
    const graph = { scene: {}, points: { A: { x: 0, y: 1, z: 0 } }, lines: { AB: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } } },
      circles: { Omega: { center: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, radius: 2 } }, objects: [], errors: [] };
    const selection = constructionSelection(graph, ["A", "AB", "Omega", "missing"]);
    expect(selection.points).toEqual([{ x: 0, y: 1, z: 0, id: "A" }]);
    expect(selection.lines.length).toBeGreaterThan(20);
    expect(selection.lines.every(line => line.every(point => Number.isFinite(point.x)))).toBe(true);
  });
});
describe("conditional fit after Run", () => {
  const view = { position: { x: 0, y: 0, z: 20 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, fov: 35 };
  it("keeps a visible construction's camera and detects an offscreen edit", () => {
    expect(constructionOutsideView([{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }], view, 800, 600)).toBe(false);
    expect(constructionOutsideView([{ x: 100, y: 0, z: 0 }], view, 800, 600)).toBe(true);
  });
  it("fits finite geometry and ignores invalid points", () => {
    const fit = fitConstructionPoints([{ x: -2, y: 0, z: 0 }, { x: 4, y: 2, z: 0 }, { x: NaN, y: 0, z: 0 }], 3, true)!;
    expect(fit.center).toEqual({ x: 1, y: 1, z: 0 }); expect(fit.radius).toBeGreaterThan(3); expect(fit.avoidOverlays).toBe(true);
    expect(fitConstructionPoints([], 1, true)).toBeNull();
  });
});
