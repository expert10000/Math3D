import * as THREE from "three";
import type { CameraSyncState } from "../components/SurfaceViewer";
import type { Point3 } from "./types";

export type DiagramVertexMove = { id: string; point: Point3; phase?: "start" | "move" | "end" | "cancel"; sessionId?: string };
export type DiagramDetailInteraction = {
  key: string;
  vertices: { id: string; point: Point3 }[];
  onMove: (move: DiagramVertexMove) => void;
  checks: { text: string; state: "ok" | "error" };
};

export function diagramDragCamera(view: CameraSyncState, width: number, height: number) {
  const camera = new THREE.PerspectiveCamera(view.fov ?? 35, width / Math.max(1, height), .001, 1e9);
  camera.position.copy(view.position); camera.up.copy(view.up); camera.lookAt(new THREE.Vector3().copy(view.target));
  camera.updateMatrixWorld();
  return camera;
}

export function diagramPointPixel(point: Point3, camera: THREE.PerspectiveCamera, width: number, height: number) {
  const p = new THREE.Vector3(point.x, point.y, point.z).project(camera);
  return { x: (p.x + 1) * width / 2, y: (1 - p.y) * height / 2, visible: p.z >= -1 && p.z <= 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 };
}

export function diagramPixelOnPlane(x: number, y: number, camera: THREE.PerspectiveCamera, width: number, height: number, z: number): Point3 | null {
  if (width <= 0 || height <= 0) return null;
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x / width * 2 - 1, 1 - y / height * 2), camera);
  const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), new THREE.Vector3());
  return point && [point.x, point.y, point.z].every(Number.isFinite) ? { x: point.x, y: point.y, z } : null;
}
