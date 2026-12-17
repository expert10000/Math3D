import { Object3D, PerspectiveCamera, Scene, Vector3 } from "three";
import { TransformControls, TransformControlsGizmo } from "three/examples/jsm/controls/TransformControls.js";
import { expect, it } from "vitest";
import { resolveViewportScale, ViewportTransformControls } from "./viewportTransformControls";

it("picks the visible scale cube when a different built-in hit volume overlaps it", () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(1, 1, 6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const target = new Object3D();
  const original = new TransformControls(camera);
  const controls = new ViewportTransformControls(camera);
  try {
    scene.add(target, original.getHelper(), controls.getHelper());
    original.attach(target).setMode("scale");
    controls.attach(target).setMode("scale");
    scene.updateMatrixWorld(true);
    const gizmo = controls.getHelper().children.find(child => child instanceof TransformControlsGizmo)!;
    const zHandle = gizmo.gizmo.scale.children.find(child => child.name === "Z")!;
    const point = new Vector3(-0.0376, -0.02, -0.5776).applyMatrix4(zHandle.matrixWorld).project(camera);
    const pointer = { x: point.x, y: point.y } as PointerEvent;
    original.pointerHover(pointer);
    expect(original.axis).toBe("XYZ");
    controls.pointerHover(pointer);
    expect(controls.axis).toBe("Z");
  } finally {
    original.getHelper().dispose();
    controls.getHelper().dispose();
  }
});

it("uses the grabbed axis for uniform scale even when another axis has a larger difference", () => {
  const requested = { x: 1, y: 1.5, z: 1 };
  const current = { x: 4, y: 1, z: 4 };
  expect(resolveViewportScale(requested, current, "Y", true)).toEqual({ x: 1.5, y: 1.5, z: 1.5 });
  expect(resolveViewportScale(requested, current, "Y", false)).toEqual(requested);
});
