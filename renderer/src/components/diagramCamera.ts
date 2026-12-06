import * as THREE from "three";

type Point = { x: number; y: number; z: number };
export type DiagramBounds = { min: Point; max: Point };

/** Fit actual extents into the unobstructed viewport, keeping room for point labels. */
export function fitDiagramCamera(camera: THREE.PerspectiveCamera, target: THREE.Vector3, bounds: DiagramBounds,
  width: number, height: number, insets = { left: 0, right: 0, top: 0, bottom: 0 }) {
  const forward = camera.position.clone().sub(target).normalize();
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
  const right = new THREE.Vector3().crossVectors(camera.up, forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();
  const center = new THREE.Vector3().addVectors(new THREE.Vector3().copy(bounds.min), new THREE.Vector3().copy(bounds.max)).multiplyScalar(0.5);
  let spanX = 0, spanY = 0, depth = 0;
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    const p = new THREE.Vector3(x, y, z).sub(center);
    spanX = Math.max(spanX, Math.abs(p.dot(right)) * 2); spanY = Math.max(spanY, Math.abs(p.dot(up)) * 2);
    depth = Math.max(depth, Math.abs(p.dot(forward)));
  }
  const availableWidth = Math.max(100, width - insets.left - insets.right);
  const availableHeight = Math.max(100, height - insets.top - insets.bottom);
  const margin = Math.min(48, availableWidth * 0.14, availableHeight * 0.14);
  const unit = Math.max(spanX / Math.max(1, availableWidth - margin * 2), spanY / Math.max(1, availableHeight - margin * 2), 0.001);
  const distance = unit * height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) + depth;
  const screenX = insets.left + availableWidth / 2, screenY = insets.top + availableHeight / 2;
  const fittedTarget = center.clone().addScaledVector(right, (width / 2 - screenX) * unit).addScaledVector(up, (screenY - height / 2) * unit);
  return { target: fittedTarget, position: fittedTarget.clone().addScaledVector(forward, distance) };
}
