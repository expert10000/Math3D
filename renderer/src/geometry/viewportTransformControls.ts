import { Vector2 } from "three";
import { TransformControls, TransformControlsGizmo } from "three/examples/jsm/controls/TransformControls.js";
import type { Vec3 } from "./types";

/** Give visible handles priority when the built-in pick volumes overlap them. */
export class ViewportTransformControls extends TransformControls {
  private readonly pointerPosition = new Vector2();
  private readonly gizmo = this.getHelper().children.find(child => child instanceof TransformControlsGizmo)?.gizmo;

  override pointerHover(pointer: Parameters<TransformControls["pointerHover"]>[0]): void {
    const handles = this.gizmo?.[this.mode];
    if (handles?.visible && this.object && !this.dragging) {
      const ray = this.getRaycaster();
      if (pointer) ray.setFromCamera(this.pointerPosition.set(pointer.x, pointer.y), this.camera);
      const hit = ray.intersectObjects(handles.children, false).find(item => item.object.visible);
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
