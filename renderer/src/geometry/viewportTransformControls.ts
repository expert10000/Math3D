import { Vector2 } from "three";
import { TransformControls, TransformControlsGizmo } from "three/examples/jsm/controls/TransformControls.js";
import type { Vec3 } from "./types";

/** Give the rendered scale handles priority over the narrower built-in pick volumes. */
export class ViewportTransformControls extends TransformControls {
  private readonly pointerPosition = new Vector2();
  private readonly scaleHandles = this.getHelper().children.find(child => child instanceof TransformControlsGizmo)
    ?.gizmo.scale.children ?? [];

  override pointerHover(pointer: Parameters<TransformControls["pointerHover"]>[0]): void {
    if (this.mode === "scale" && this.object && !this.dragging) {
      const ray = this.getRaycaster();
      if (pointer) ray.setFromCamera(this.pointerPosition.set(pointer.x, pointer.y), this.camera);
      const hit = ray.intersectObjects(this.scaleHandles, false).find(item => item.object.visible);
      if (hit) {
        this.axis = hit.object.name as TransformControls["axis"];
        return;
      }
    }
    super.pointerHover(pointer);
  }
}

export function resolveViewportScale(requested: Vec3, current: Vec3, handle: string | null, uniform: boolean): Vec3 {
  const scale = {
    x: Math.max(1e-6, requested.x),
    y: Math.max(1e-6, requested.y),
    z: Math.max(1e-6, requested.z),
  };
  if (!uniform) return scale;
  const axes = ["x", "y", "z"] as const;
  const activeAxes = axes.filter(axis => handle?.includes(axis.toUpperCase()));
  const dominant = (activeAxes.length ? activeAxes : axes).reduce((best, axis) =>
    Math.abs(scale[axis] - current[axis]) > Math.abs(scale[best] - current[best]) ? axis : best);
  return { x: scale[dominant], y: scale[dominant], z: scale[dominant] };
}
