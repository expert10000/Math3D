import { expect, it } from "vitest";
import * as THREE from "three";
import { fitDiagramCamera } from "./diagramCamera";

it.each([[1400, 760, 340], [680, 480, 250], [400, 700, 0]])("fits all extents with label margin at %sx%s and a %spx legend", (width, height, legend) => {
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 1000);
  camera.position.set(0, 0, 20);
  const bounds = { min: { x: -24, y: -14, z: 0 }, max: { x: 4, y: 12, z: 0 } };
  const fit = fitDiagramCamera(camera, new THREE.Vector3(), bounds, width, height, { left: legend, right: 0, top: 0, bottom: 0 });
  camera.position.copy(fit.position); camera.lookAt(fit.target); camera.updateMatrixWorld();
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) {
    const p = new THREE.Vector3(x, y, 0).project(camera);
    const screenX = (p.x + 1) * width / 2, screenY = (1 - p.y) * height / 2;
    expect(screenX).toBeGreaterThan(legend + 20); expect(screenX).toBeLessThan(width - 20);
    expect(screenY).toBeGreaterThan(20); expect(screenY).toBeLessThan(height - 20);
  }
});
