import { describe, expect, it } from "vitest";
import { createGeometryObject } from "./proceduralObjects";
import { boardPlacementVertex, constrainSpherePlaneContact, nearestPlacementAxis, placementEdgeIntersection, placementEdgePairIntersection,
  placementLocalGrid, primitivePlacementFaceCentre, projectToPlacementPlane, relativePlacementPoint,
  spherePlacementPosition, SPHERE_PLANE_CONTACT_PARAM } from "./precisePlacement";
import { DEFAULT_GEOMETRY_VIEWPORT_REFERENCES, geometryConstructionFrame } from "./viewportReferences";
import { executeSceneScript } from "./scripting/sceneScriptExecutor";
import { serializeSceneToScript } from "./scripting/sceneScriptSerializer";

describe("precise Geometry placement", () => {
  const xy = geometryConstructionFrame("xy", 2);
  const board = { ...DEFAULT_GEOMETRY_VIEWPORT_REFERENCES.board, enabled: true };

  it("finds board vertices and unique edge-plane intersections at the configured height", () => {
    expect(boardPlacementVertex(xy, board, { x: 1.24, y: -2.7, z: 8 })).toEqual({ x: 1, y: -3, z: 2 });
    expect(boardPlacementVertex(xy, board, { x: 8, y: 1, z: 2 })).toBeNull();
    expect(placementEdgeIntersection({ a: { x: 0, y: 0, z: 0 }, b: { x: 3, y: 0, z: 6 } }, xy))
      .toEqual({ x: 1, y: 0, z: 2 });
    expect(placementEdgeIntersection({ a: { x: 0, y: 0, z: 2 }, b: { x: 3, y: 0, z: 2 } }, xy)).toBeNull();
    const horizontal = { a: { x: 0, y: 0, z: 1 }, b: { x: 4, y: 0, z: 1 } };
    const vertical = { a: { x: 3, y: -2, z: 1 }, b: { x: 3, y: 1, z: 1 } };
    expect(placementEdgePairIntersection(horizontal, vertical)).toEqual({ x: 3, y: 0, z: 1 });
    expect(placementEdgePairIntersection(horizontal, { a: { ...vertical.a, z: 2 }, b: { ...vertical.b, z: 2 } })).toBeNull();
    expect(placementEdgePairIntersection(horizontal, horizontal)).toBeNull();
  });

  it("places a point in world or object-local coordinates and snaps to a local grid", () => {
    const centre = { x: 2, y: 3, z: 0 }, offset = { x: 2, y: 0, z: 0 }, rotation = { x: 0, y: 0, z: 90 };
    expect(relativePlacementPoint(centre, offset)).toEqual({ x: 4, y: 3, z: 0 });
    const local = relativePlacementPoint(centre, offset, rotation);
    expect(local.x).toBeCloseTo(2);
    expect(local.y).toBeCloseTo(5);
    expect(local.z).toBe(0);
    const snapped = placementLocalGrid({ x: 2.1, y: 4.7, z: 0.1 }, centre, rotation, 1);
    expect(snapped.x).toBeCloseTo(2);
    expect(snapped.y).toBeCloseTo(5);
    expect(snapped.z).toBe(0);
    expect(nearestPlacementAxis({ x: 0.1, y: 3, z: 1 })).toEqual({ x: 0, y: 3, z: 0 });
    expect(projectToPlacementPlane({ x: 2, y: 3, z: 4 }, xy.origin, { x: 0, y: 0, z: 2 }))
      .toEqual({ x: 2, y: 3, z: 2 });
  });

  it("uses the centre of an analytic box face instead of a display triangle", () => {
    const box = createGeometryObject("box", "box");
    box.params = { ...box.params, width: 4, height: 2, depth: 2 };
    const centre = primitivePlacementFaceCentre(box, { x: 1.5, y: 0.4, z: 1 });
    expect(centre).toEqual({ x: 0, y: 0, z: 1 });
  });

  it("distinguishes sphere centre, tangency, and height above a cell", () => {
    const hover = { x: 1.2, y: -2.8, z: 5 };
    const settings = { height: "", align: false, maintain: false };
    expect(spherePlacementPosition(hover, xy, board, 1.5, { ...settings, mode: "centre-on-plane" }))
      .toEqual({ x: 1.2, y: -2.8, z: 2 });
    expect(spherePlacementPosition(hover, xy, board, 1.5, { ...settings, mode: "tangent-to-plane" }))
      .toEqual({ x: 1.2, y: -2.8, z: 3.5 });
    expect(spherePlacementPosition(hover, xy, board, 1.5, { ...settings, mode: "above-cell", height: "4" }))
      .toEqual({ x: 1.5, y: -2.5, z: 6 });
  });

  it("keeps loaded contact through unrestricted translation, radius edits and non-uniform scaling", () => {
    const sphere = createGeometryObject("sphere", "sphere");
    sphere.params = { ...sphere.params, radius: 2, [SPHERE_PLANE_CONTACT_PARAM]: '{"axis":"xz","offset":3}' };
    const loaded = JSON.parse(JSON.stringify(sphere)) as typeof sphere;
    loaded.transform.position = { x: 9, y: 20, z: -4 };
    const moved = constrainSpherePlaneContact(loaded);
    expect(moved.transform.position).toEqual({ x: 9, y: 5, z: -4 });
    const scaled = constrainSpherePlaneContact({ ...moved,
      params: { ...moved.params, radius: 3 },
      transform: { ...moved.transform, scale: { x: 4, y: 2, z: 1 }, rotation: { x: 0, y: 0, z: 90 } } });
    expect(scaled.transform.position.y).toBeCloseTo(15);
    expect(constrainSpherePlaneContact(scaled)).toBe(scaled);
  });

  it("preserves the contact definition through a scene script round trip", () => {
    const sphere = createGeometryObject("sphere", "sphere");
    sphere.params = { ...sphere.params, radius: 2, [SPHERE_PLANE_CONTACT_PARAM]: '{"axis":"xy","offset":3}' };
    const script = serializeSceneToScript([sphere]);
    const result = executeSceneScript({ script, objects: [], datasetObjectIds: [] });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.objects[0].params[SPHERE_PLANE_CONTACT_PARAM]).toBe(sphere.params[SPHERE_PLANE_CONTACT_PARAM]);
    expect(result.objects[0].transform.position.z).toBe(5);
  });
});
