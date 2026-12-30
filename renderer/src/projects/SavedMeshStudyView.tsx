import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { disposeOrbitControls } from "../utils/disposeOrbitControls";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { pickedMeshVertex } from "./savedMeshExploration";
import { validRHSurfaceCamera, type RHSurfaceCamera } from "@math3d/core";

/** A view of the saved buffers, independent of the live Surface's display mesh. */
export type SavedMeshStudyViewHandle = { captureImage: () => string };
export const SavedMeshStudyView = forwardRef<SavedMeshStudyViewHandle, { mesh: SurfaceMeshData; colors?: Float32Array | null; shaded?: boolean; picking?: boolean; onPick?: (index: number) => void; onInspect?: (index: number) => void; onCancelPick?: () => void; inspected?: number; start?: number; end?: number; path?: readonly number[] | null; label?: string; probePosition?: readonly [number, number, number]; landscape?: boolean; cameraPose?: RHSurfaceCamera; onCameraPose?: (pose: RHSurfaceCamera) => void }>(({ mesh, colors, shaded = false, picking = false, onPick, onInspect, onCancelPick, inspected, start, end, path, label = "Saved Mesh study", probePosition, landscape = false, cameraPose, onCameraPose }, ref) => {
  const host = useRef<HTMLDivElement>(null), runtime = useRef<{ geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial | THREE.MeshLambertMaterial; overlays: THREE.Group; radius: number; fit: () => void; render: () => void; capture: () => string } | null>(null);
  const pickState = useRef({ picking, onPick, onInspect, onCancelPick }); pickState.current = { picking, onPick, onInspect, onCancelPick };
  const poseState = useRef({ cameraPose, onCameraPose });
  poseState.current = { cameraPose, onCameraPose };
  useImperativeHandle(ref, () => ({ captureImage: () => { if (!runtime.current) throw new TypeError("Wait for the saved Mesh view to load."); return runtime.current.capture(); } }), []);
  const [error, setError] = useState("");
  useEffect(() => {
    const container = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); setError(""); }
    catch (failure) { setError(`Saved Mesh view unavailable: ${(failure as Error).message}`); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0xf1f5f9);
    renderer.domElement.setAttribute("aria-label", label + ": drag to orbit, wheel to zoom");
    renderer.domElement.tabIndex = 0;
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions.slice(), 3));
    if (mesh.indices) geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
    geometry.computeBoundingSphere();
    const options = { color: 0x4a6aaa, side: THREE.DoubleSide } as const;
    const material = shaded ? new THREE.MeshLambertMaterial(options) : new THREE.MeshBasicMaterial(options);
    if (shaded) {
      geometry.computeVertexNormals();
      const light = new THREE.DirectionalLight(0xffffff, 1.8);
      light.position.set(-2, 1, 3);
      scene.add(light, new THREE.AmbientLight(0xffffff, 1.1));
    }
    const surface = new THREE.Mesh(geometry, material), overlays = new THREE.Group();
    scene.add(surface, overlays);
    const camera = new THREE.PerspectiveCamera(40, 1, .001, 1000);
    if (landscape) camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    const lattice = landscape ? new THREE.GridHelper(2.4, 12, 0x849ca8, 0xc3d1d9) : null;
    if (lattice) { lattice.rotation.x = Math.PI / 2; lattice.position.z = -1.02; scene.add(lattice); }
    const centre = geometry.boundingSphere?.center ?? new THREE.Vector3(), radius = Math.max(geometry.boundingSphere?.radius ?? 1, 1e-6);
    const render = () => renderer.render(scene, camera);
    const fit = () => {
      const distance = radius / Math.sin(THREE.MathUtils.degToRad(20)) * Math.max(1, 1 / camera.aspect) * (landscape ? .9 : 1.15);
      camera.near = Math.max(radius * .001, 1e-9); camera.far = distance * 20;
      camera.position.copy(centre).add((landscape ? new THREE.Vector3(1.25, -1.5, 1.15) : new THREE.Vector3(1, .65, 1.5)).normalize().multiplyScalar(distance));
      controls.target.copy(centre); camera.updateProjectionMatrix(); controls.update(); render();
    };
    const publishPose = () => {
      if (!poseState.current.onCameraPose) return;
      const relative = (position: THREE.Vector3) => position.clone().sub(centre).divideScalar(radius).toArray();
      const pose = { eye: relative(camera.position), target: relative(controls.target) };
      if (validRHSurfaceCamera(pose)) poseState.current.onCameraPose(pose);
    };
    const resize = () => { camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1); camera.updateProjectionMatrix(); renderer.setSize(container.clientWidth, container.clientHeight); render(); };
    controls.addEventListener("change", render);
    const observer = new ResizeObserver(resize); observer.observe(container);
    let down: { x: number; y: number; button: number } | null = null;
    const pointerDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, button: event.button }; };
    const pointerUp = (event: PointerEvent) => {
      const began = down; down = null;
      if (!began || began.button !== 0 || Math.hypot(event.clientX - began.x, event.clientY - began.y) > 5) return;
      const box = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height), camera);
      const hit = ray.intersectObject(surface)[0];
      if (hit?.faceIndex != null) {
        const index = pickedMeshVertex(mesh, hit.faceIndex, hit.point);
        if (pickState.current.picking) pickState.current.onPick?.(index); else pickState.current.onInspect?.(index);
      }
    };
    const keyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { pickState.current.onCancelPick?.(); event.preventDefault(); } };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("keydown", keyDown);
    runtime.current = { geometry, material, overlays, radius, fit: () => { fit(); publishPose(); },
      render, capture: () => { render(); return renderer.domElement.toDataURL("image/png"); } };
    resize(); fit();
    const pose = poseState.current.cameraPose;
    if (poseState.current.onCameraPose) {
      controls.minDistance = radius * .002;
      controls.maxDistance = radius * 100;
      camera.far = radius * 2000;
      camera.updateProjectionMatrix();
    }
    if (validRHSurfaceCamera(pose)) {
      camera.position.fromArray(pose.eye).multiplyScalar(radius).add(centre);
      controls.target.fromArray(pose.target).multiplyScalar(radius).add(centre);
      controls.update();
    }
    controls.addEventListener("end", publishPose);
    return () => { runtime.current = null; lattice?.dispose(); observer.disconnect(); disposeOrbitControls(controls); renderer.domElement.removeEventListener("pointerdown", pointerDown); renderer.domElement.removeEventListener("pointerup", pointerUp); renderer.domElement.removeEventListener("keydown", keyDown); disposeOverlays(overlays); geometry.dispose(); material.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); };
  }, [mesh, label, shaded, landscape]);
  useEffect(() => {
    const view = runtime.current; if (!view) return;
    if (colors) view.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3)); else view.geometry.deleteAttribute("color");
    view.material.vertexColors = !!colors; view.material.color.set(colors ? 0xffffff : 0x4a6aaa); view.material.needsUpdate = true; view.render();
  }, [mesh, colors, shaded, label]);
  useEffect(() => {
    const view = runtime.current; if (!view) return;
    disposeOverlays(view.overlays);
    const valid = (index: number | undefined): index is number => index !== undefined && Number.isSafeInteger(index) && index >= 0 && index < mesh.positions.length / 3;
    for (const [index, color] of [[start, 0x16a34a], [end, 0x9333ea], [inspected, 0x0891b2]] as const) if (valid(index)) {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(view.radius * .018, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false }));
      marker.position.fromArray(mesh.positions, 3 * index); marker.renderOrder = 2; view.overlays.add(marker);
    }
    if (probePosition?.every(Number.isFinite)) {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(view.radius * .018, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0x0891b2, depthTest: false }));
      marker.position.set(...probePosition); marker.renderOrder = 2; view.overlays.add(marker);
    }
    if (path?.length && path.every(valid)) {
      const geometry = new THREE.BufferGeometry().setFromPoints(path.map(index => new THREE.Vector3().fromArray(mesh.positions, 3 * index)));
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false })); line.renderOrder = 1; view.overlays.add(line);
    }
    view.render();
  }, [mesh, label, shaded, start, end, path, inspected, probePosition]);
  return <div style={{ maxWidth: 760 }}>
    <button type="button" data-testid="project-study-view-fit" onClick={() => runtime.current?.fit()}>{label === "Saved Mesh study" ? "Fit saved Mesh" : "Fit surface"}</button>
    <small> Drag to orbit · wheel to zoom</small>
    <div data-testid="project-study-viewport" ref={host} style={{ width: "100%", height: 340, border: "1px solid #94a3b8", borderRadius: 8, overflow: "hidden", boxSizing: "border-box", cursor: picking ? "crosshair" : "grab" }} />
    {error && <div role="alert">{error}</div>}
  </div>;
});

const disposeOverlays = (group: THREE.Group) => {
  for (const child of [...group.children]) {
    const item = child as THREE.Mesh;
    item.geometry?.dispose();
    const materials = Array.isArray(item.material) ? item.material : [item.material];
    materials.forEach(material => material?.dispose()); group.remove(child);
  }
};
