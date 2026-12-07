import { expect, it } from "vitest";
import { diagramDragCamera, diagramPixelOnPlane, diagramPointPixel } from "./diagramVertexDrag";

it.each([[420, 400, 10], [300, 180, 5], [600, 260, 16]])("maps detail pixels to the correct workplane after pan/zoom at %sx%s", (width, height, distance) => {
  const view = { position: { x: .3, y: -.4, z: 1.5 + distance }, target: { x: .3, y: -.4, z: 1.5 }, up: { x: 0, y: 1, z: 0 }, fov: 35 };
  const camera = diagramDragCamera(view, width, height), point = { x: -.2, y: .1, z: 1.5 };
  const pixel = diagramPointPixel(point, camera, width, height), restored = diagramPixelOnPlane(pixel.x, pixel.y, camera, width, height, point.z)!;
  expect(restored.x).toBeCloseTo(point.x, 10); expect(restored.y).toBeCloseTo(point.y, 10); expect(restored.z).toBe(point.z);
  const moved = diagramPixelOnPlane(pixel.x + 20, pixel.y - 10, camera, width, height, point.z)!;
  const unitsPerPixel = 2 * distance * Math.tan(35 * Math.PI / 360) / height;
  expect(moved.x - point.x).toBeCloseTo(20 * unitsPerPixel, 10);
  expect(moved.y - point.y).toBeCloseTo(10 * unitsPerPixel, 10);
});

it("keeps an off-center grab from snapping the vertex to the pointer", () => {
  const camera = diagramDragCamera({ position: { x: 0, y: 0, z: 8 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }, 400, 400);
  const point = { x: 1, y: 1, z: 0 }, pixel = diagramPointPixel(point, camera, 400, 400);
  const grab = diagramPixelOnPlane(pixel.x + 12, pixel.y + 8, camera, 400, 400, 0)!;
  const movedGrab = diagramPixelOnPlane(pixel.x + 32, pixel.y + 8, camera, 400, 400, 0)!;
  const moved = { x: movedGrab.x + point.x - grab.x, y: movedGrab.y + point.y - grab.y, z: 0 };
  expect(diagramPointPixel(moved, camera, 400, 400).x).toBeCloseTo(pixel.x + 20, 10);
  expect(moved.y).toBeCloseTo(point.y, 10);
  expect(diagramPixelOnPlane(0, 0, camera, 0, 0, 0)).toBeNull();
});
