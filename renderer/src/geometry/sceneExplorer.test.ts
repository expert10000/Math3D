import { describe, expect, it } from "vitest";
import { createGeometryObject } from "./proceduralObjects";
import {
  buildSceneExplorerIndex,
  collectSceneExplorerDependents,
  describeExplorerPrimitive,
  sceneExplorerPrimaryPolyline,
  type SceneExplorerEntry,
} from "./sceneExplorer";

const entry = (id: string, name: string): SceneExplorerEntry => ({
  id, localId: id, kind: "object", name, definition: name, state: "Free",
  visible: true, locked: false, showLabel: false, color: "#000000",
});

describe("Geometry Scene Explorer", () => {
  it("uses the scene object for vertex inputs and retains every source", () => {
    const entries = [entry("object:a", "A"), entry("object:b", "B"), entry("math:m", "M")];
    const index = buildSceneExplorerIndex(entries, [
      { id: "scene", kind: "scene-root", label: "Scene" },
      { id: "vertex:a:1", kind: "vertex-reference", label: "Vertex #1", objectId: "a" },
    ], [
      { sourceId: "scene", targetId: "object:a", relation: "contains" },
      { sourceId: "object:a", targetId: "vertex:a:1", relation: "contains" },
      { sourceId: "vertex:a:1", targetId: "math:m", relation: "derived-from" },
      { sourceId: "object:b", targetId: "math:m", relation: "derived-from" },
    ]);
    expect(index.sources.get("math:m")).toMatchObject([
      { id: "object:a", label: "A", reference: "Vertex #1" },
      { id: "object:b", label: "B" },
    ]);
    expect(index.sources.get("object:a")).toBeUndefined();
    expect(index.dependents.get("object:a")).toMatchObject([{ id: "math:m" }]);
  });

  it("previews direct and indirect dependents once while tolerating loops and missing sources", () => {
    const entries = [entry("object:a", "A"), entry("math:m", "M"), entry("math:n", "N")];
    const index = buildSceneExplorerIndex(entries, [], [
      { sourceId: "object:a", targetId: "math:m", relation: "derived-from" },
      { sourceId: "math:m", targetId: "math:n", relation: "depends-on" },
      { sourceId: "math:n", targetId: "object:a", relation: "aligned-to" },
      { sourceId: "object:removed", targetId: "math:n", relation: "derived-from" },
    ]);
    expect(collectSceneExplorerDependents(index, "object:a").map(link => link.id)).toEqual(["math:m", "math:n"]);
    expect(index.sources.get("math:n")).toMatchObject([
      { id: "math:m", label: "M" },
      { id: "object:removed", label: "Missing scene source" },
    ]);
  });

  it("joins contiguous curve segments and preserves the closed path for handoff", () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 1, y: 0, z: 0 };
    const c = { x: 0, y: 1, z: 0 };
    expect(sceneExplorerPrimaryPolyline([[a, b], [b, c], [c, a]])).toEqual({ points: [a, b, c], closed: true });
    expect(sceneExplorerPrimaryPolyline([[a, b], [c, a, b, c]])).toEqual({ points: [c, a, b], closed: true });
  });

  it("distinguishes renamed point markers, transformed spheres and fitted snapshots", () => {
    const point = createGeometryObject("sphere", "a");
    point.name = "A";
    point.params.scenePoint = true;
    point.transform.position = { x: 4, y: 0, z: 0 };
    expect(describeExplorerPrimitive(point, "Sphere", [])).toEqual({ definition: "(4, 0, 0)", state: "Free" });

    const sphere = createGeometryObject("sphere", "s");
    sphere.transform.scale.x = 2;
    expect(describeExplorerPrimitive(sphere, "Sphere", []).definition).toBe("Ellipsoid((0, 0, 0), 2, 1, 1)");
    sphere.params.constructionKind = "sphere-through-four-points";
    expect(describeExplorerPrimitive(sphere, "Sphere", ["A", "B", "C", "D"])).toMatchObject({
      definition: "SphereThroughPoints(A, B, C, D)", state: "Computed",
    });
  });
});
