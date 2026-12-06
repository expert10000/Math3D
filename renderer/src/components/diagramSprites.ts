import * as THREE from "three";
import { layoutDiagramLabels } from "./diagramLayout";

/** Called before drawing, so zoom/orbit/resize keep label size and spacing consistent. */
export function updateDiagramSprites(group: THREE.Group, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
  if (!(camera instanceof THREE.PerspectiveCamera)) return;
  const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
  if (!width || !height) return;
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const sprites = group.children.filter((object): object is THREE.Sprite => object instanceof THREE.Sprite && !!object.userData.diagramLabel);
  const active = sprites.filter(sprite => {
    const anchor = sprite.userData.diagramLabel.anchor as THREE.Vector3;
    const projected = anchor.clone().project(camera);
    const visible = projected.z >= -1 && projected.z <= 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
    sprite.visible = visible;
    return visible;
  });
  const anchors = active.map(sprite => {
    const data = sprite.userData.diagramLabel;
    const projected = (data.anchor as THREE.Vector3).clone().project(camera);
    return { x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2, width: data.width, height: data.height };
  });
  const boxes = layoutDiagramLabels(anchors, { x: 10, y: 10, width: width - 20, height: height - 20 });
  const leaders: number[] = [];
  active.forEach((sprite, index) => {
    const data = sprite.userData.diagramLabel, anchor = data.anchor as THREE.Vector3;
    const depth = -anchor.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const unit = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / height;
    const box = boxes[index], pixel = anchors[index];
    sprite.scale.set(box.width * unit, box.height * unit, 1);
    sprite.position.copy(anchor).addScaledVector(right, (box.x + box.width / 2 - pixel.x) * unit)
      .addScaledVector(up, -(box.y + box.height / 2 - pixel.y) * unit);
    sprite.updateMatrixWorld(true);
    const x = Math.max(box.x, Math.min(box.x + box.width, pixel.x));
    const y = Math.max(box.y, Math.min(box.y + box.height, pixel.y));
    if (Math.hypot(x - pixel.x, y - pixel.y) > 18) {
      const end = anchor.clone().addScaledVector(right, (x - pixel.x) * unit).addScaledVector(up, -(y - pixel.y) * unit);
      leaders.push(anchor.x, anchor.y, anchor.z, end.x, end.y, end.z);
    }
  });
  let leader = group.userData.diagramLeader as THREE.LineSegments | undefined;
  if (!leader && leaders.length) {
    leader = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65, depthTest: false, depthWrite: false }));
    leader.frustumCulled = false; leader.renderOrder = 315;
    group.userData.diagramLeader = leader; group.add(leader);
  }
  if (leader) { leader.geometry.setAttribute("position", new THREE.Float32BufferAttribute(leaders, 3)); leader.geometry.setDrawRange(0, leaders.length / 3); }
}
