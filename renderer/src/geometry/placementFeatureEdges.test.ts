import { BoxGeometry, PlaneGeometry, SphereGeometry, type BufferGeometry } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { describe, expect, it } from "vitest";
import { buildGeometryPlacementFeatureEdges, nearestPointOnSegments } from "./placementFeatureEdges";

const featureEdges = (geometry: BufferGeometry) => {
  const edges = buildGeometryPlacementFeatureEdges({
    positions: Float32Array.from(geometry.getAttribute("position").array),
    indices: geometry.index ? Uint32Array.from(geometry.index.array) : null,
  });
  geometry.dispose();
  if (!edges) throw new Error("Expected a complete mesh");
  return edges;
};

describe("Geometry placement feature edges", () => {
  it.each([1, 4])("snaps to the box crease with %i segments per face direction", segments => {
    const features = featureEdges(new BoxGeometry(2, 2, 2, segments, segments, segments));
    expect(features.segments).toHaveLength(12 * segments);
    expect(nearestPointOnSegments({ x: 0.6, y: 0.5, z: 1 }, features.segments).point)
      .toEqual({ x: 1, y: 0.5, z: 1 });
  });

  it("uses the perimeter of a triangle-soup plane", () => {
    const indexed = new PlaneGeometry(2, 2, 4, 4);
    const features = featureEdges(indexed.toNonIndexed());
    indexed.dispose();
    expect(features.segments).toHaveLength(16);
    expect(nearestPointOnSegments({ x: 0.6, y: 0.5, z: 0 }, features.segments).point)
      .toEqual({ x: 1, y: 0.5, z: 0 });
  });

  it("does not qualify a preselected diagonal even with opposite face winding", () => {
    const features = buildGeometryPlacementFeatureEdges({
      positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
      indices: new Uint32Array([0, 1, 2, 0, 3, 2]),
    });
    expect(features?.segments).toHaveLength(4);
    expect(features?.edgeForVertices(0, 2)).toBeUndefined();
    expect(features?.edgeForVertices(0, 1)).toBeDefined();
  });

  it("provides no target on a smooth closed sphere with no qualified creases", () => {
    const render = new SphereGeometry(1, 32, 20);
    render.deleteAttribute("normal");
    render.deleteAttribute("uv");
    const features = featureEdges(mergeVertices(render, 1e-8));
    render.dispose();
    expect(features.segments).toHaveLength(0);
    expect(nearestPointOnSegments({ x: 0, y: 0, z: 1 }, features.segments).point).toBeNull();
  });

  it("withholds qualification when the full mesh exceeds the work limit", () => {
    expect(buildGeometryPlacementFeatureEdges({
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array(180_003),
    })).toBeNull();
  });
});
