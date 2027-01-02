import { curveRenderSegments } from "../curveAnalysis/curveRenderSamples";
import type { CurveSectionAreaFill } from "../curveAnalysis/curveSectionArea";
import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { disposeOrbitControls } from "../utils/disposeOrbitControls";
import { configureOrbitControlsForTouch, installViewerTouchGestures } from "../utils/viewerTouchGestures";
import AxisGizmo from "./AxisGizmo";
import { observeViewerRenderer, viewerGpuPreference } from "../workspace/viewerGpuCapabilities";
import { applyCameraOrientation, CAMERA_ORIENTATION_LABEL, orbitCameraAroundTarget, type CameraOrientation } from "./cameraOrientation";

export type CurveViewerVec3 = { x: number; y: number; z: number };
type ContactPoints = { a: CurveViewerVec3; b: CurveViewerVec3 };

export type CurveViewerGlyph = {
  point: CurveViewerVec3;
  tangent?: CurveViewerVec3 | null;
  normal?: CurveViewerVec3 | null;
  binormal?: CurveViewerVec3 | null;
};

export type CurveViewerProps = {
  otherCurves?: {id:string;label:string;samples:CurveViewerVec3[];closed:boolean;color:number;selected:boolean}[];
  onSelectCurve?: (id:string)=>void;
  samples: CurveViewerVec3[];
  sampleColors?: readonly string[];
  dimension: 2 | 3;
  closed?: boolean;
  frameGlyphs?: CurveViewerGlyph[];
  probeGlyph?: CurveViewerGlyph | null;
  showTangent?: boolean;
  showNormal?: boolean;
  showBinormal?: boolean;
  frameScale?: number;
  resetToken?: number;
  renderingPaused?: boolean;
  showCurve?: boolean;
  showSamples?: boolean;
  showAxes?: boolean;
  showGrid?: boolean;
  curvatureComb?: ReadonlyArray<readonly [CurveViewerVec3, CurveViewerVec3]>;
  evolutePoints?: CurveViewerVec3[];
  osculatingCircle?: { center: CurveViewerVec3; radius: number; normal: CurveViewerVec3 } | null;
  evidencePlanes?: Array<{ point: CurveViewerVec3; normal: CurveViewerVec3; color: number }>;
  controlPoints?: CurveViewerVec3[];
  constructionLevels?: CurveViewerVec3[][];
  knotPoints?: CurveViewerVec3[];
  weights?: number[];
  analysisMarkers?: Array<{ point: CurveViewerVec3; color?: number }>;
  contact?: ContactPoints | null;
  sectionFill?: CurveSectionAreaFill | null;
  tubePreview?: { radius: number; color?: number } | null;
  onSelectSample?: (sampleIndex: number) => void;
};

const TANGENT_COLOR = new THREE.Color(0x0ea5e9);
const NORMAL_COLOR = new THREE.Color(0x22c55e);
const BINORMAL_COLOR = new THREE.Color(0xf97316);
const CONTACT_A_COLOR = 0x0f766e;
const CONTACT_B_COLOR = 0xc2410c;
// Keep omitted overlays stable when the viewer updates its own camera state.
const EMPTY_OVERLAY: never[] = [];

const vecFrom = (value: CurveViewerVec3) => new THREE.Vector3(value.x, value.y, value.z);

const finiteVec = (value: CurveViewerVec3 | null | undefined): value is CurveViewerVec3 =>
  !!value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z);

const safeUnit = (value: CurveViewerVec3 | null | undefined) => {
  if (!finiteVec(value)) return null;
  const v = vecFrom(value);
  const len = v.length();
  if (len <= 1e-9) return null;
  return v.multiplyScalar(1 / len);
};

const disposeSceneObjects = (root: THREE.Object3D, retained?: ReadonlySet<THREE.Material>) => {
  root.traverse((node) => {
    const withGeometry = node as THREE.Object3D & { geometry?: THREE.BufferGeometry };
    if (withGeometry.geometry) withGeometry.geometry.dispose();

    const withMaterial = node as THREE.Object3D & {
      material?: THREE.Material | THREE.Material[] | null;
    };
    const materials = Array.isArray(withMaterial.material) ? withMaterial.material : [withMaterial.material];
    for (const material of materials) if (material && !retained?.has(material)) material.dispose();
  });
};

function createCurveMaterials() {
  const line = new THREE.LineBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.95 });
  const coloredLine = new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.95 });
  const marker = new THREE.MeshLambertMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.25 });
  const comb = new THREE.LineBasicMaterial({ color: 0xdb2777, transparent: true, opacity: 0.7 });
  const glyph = {
    tangent: new THREE.LineBasicMaterial({ color: TANGENT_COLOR, transparent: true, opacity: 0.85 }),
    normal: new THREE.LineBasicMaterial({ color: NORMAL_COLOR, transparent: true, opacity: 0.85 }),
    binormal: new THREE.LineBasicMaterial({ color: BINORMAL_COLOR, transparent: true, opacity: 0.85 }),
  };
  return { line, coloredLine, marker, comb, glyph, all: new Set<THREE.Material>([line, coloredLine, marker, comb, ...Object.values(glyph)]) };
}

const hasContactGap = ({ a, b }: ContactPoints) => a.x !== b.x || a.y !== b.y || a.z !== b.z;

function drawContact(group: THREE.Group, contact: ContactPoints | null, frameScale: number) {
  disposeSceneObjects(group);
  group.clear();
  if (!contact) return;
  const { a, b } = contact;
  const hasGap = hasContactGap(contact);
  if (hasGap) {
    const gap = new THREE.Line(new THREE.BufferGeometry().setFromPoints([vecFrom(a), vecFrom(b)]),
      new THREE.LineBasicMaterial({ color: 0x475569, depthTest: false, depthWrite: false }));
    gap.renderOrder = 1;
    group.add(gap);
  }
  const radius = Math.max(0.018, frameScale * 0.07);
  const endpoints = hasGap ? [a, b] : [a];
  endpoints.forEach((point, index) => {
    const marker = new THREE.Mesh(new THREE.SphereGeometry(index === 0 ? radius : radius * 0.72, 12, 8),
      new THREE.MeshBasicMaterial({ color: index === 0 ? CONTACT_A_COLOR : CONTACT_B_COLOR, depthTest: false, depthWrite: false }));
    marker.position.copy(vecFrom(point));
    marker.renderOrder = 2 + index;
    group.add(marker);
  });
}

function drawSectionFill(group: THREE.Group, fill: CurveSectionAreaFill | null) {
  disposeSceneObjects(group);
  group.clear();
  if (!fill) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(fill.positions, 3));
  geometry.setIndex(fill.indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x0d9488, opacity: 0.32, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.renderOrder = -1;
  group.add(mesh);
}

type ProbeOverlay = {
  glyph: CurveViewerProps["probeGlyph"];
  circle: CurveViewerProps["osculatingCircle"];
};

function createProbeOverlay(scene: THREE.Scene, frameScale: number, showTangent: boolean, showNormal: boolean, showBinormal: boolean,
  markerMaterial: THREE.MeshLambertMaterial) {
  const marker = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.015, frameScale * 0.08), 16, 12), markerMaterial);
  const length = Math.max(frameScale * 1.35, 0.08);
  const axes = ([
    ["tangent", showTangent, TANGENT_COLOR], ["normal", showNormal, NORMAL_COLOR], ["binormal", showBinormal, BINORMAL_COLOR],
  ] as const).filter(([, visible]) => visible).map(([field, , color]) => ({
    field, arrow: new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), length,
      color.getHex(), length * 0.25, length * 0.14),
  }));
  const circleGeometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(65 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  circleGeometry.setAttribute("position", positions);
  const circleLine = new THREE.Line(circleGeometry, new THREE.LineBasicMaterial({ color: 0xf59e0b }));
  scene.add(marker, ...axes.map(({ arrow }) => arrow), circleLine);

  let probePoints: THREE.Vector3[] = [];
  let last: ProbeOverlay | undefined;
  return {
    points: () => probePoints,
    update(next: ProbeOverlay) {
      const { glyph, circle } = next;
      if (!last || glyph !== last.glyph) {
        marker.visible = finiteVec(glyph?.point);
        if (marker.visible && glyph) marker.position.copy(vecFrom(glyph.point));
        probePoints = marker.visible ? [marker.position.clone()] : [];
        for (const { field, arrow } of axes) {
          const direction = marker.visible ? safeUnit(glyph?.[field]) : null;
          arrow.visible = direction !== null;
          if (!direction) continue;
          arrow.position.copy(marker.position);
          arrow.setDirection(direction);
          probePoints.push(marker.position.clone().addScaledVector(direction, length));
        }
      }
      if (!last || circle !== last.circle) {
        const normal = safeUnit(circle?.normal);
        circleLine.visible = false;
        if (circle && normal && finiteVec(circle.center) && Number.isFinite(circle.radius) && circle.radius > 0) {
          const reference = Math.abs(normal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          const axisA = new THREE.Vector3().crossVectors(reference, normal).normalize();
          const axisB = new THREE.Vector3().crossVectors(normal, axisA).normalize();
          const center = vecFrom(circle.center), point = new THREE.Vector3();
          for (let index = 0; index < positions.count; index++) {
            const angle = Math.PI * 2 * index / (positions.count - 1);
            point.copy(center).addScaledVector(axisA, Math.cos(angle) * circle.radius)
              .addScaledVector(axisB, Math.sin(angle) * circle.radius);
            positions.setXYZ(index, point.x, point.y, point.z);
          }
          positions.needsUpdate = true;
          circleGeometry.computeBoundingSphere();
          circleLine.visible = true;
        }
      }
      last = next;
    },
  };
}

export const CurveViewer: React.FC<CurveViewerProps> = ({
  otherCurves = EMPTY_OVERLAY,
  onSelectCurve,
  samples,
  sampleColors,
  dimension,
  closed = false,
  frameGlyphs: frameGlyphsProp = EMPTY_OVERLAY,
  probeGlyph = null,
  showTangent = true,
  showNormal = true,
  showBinormal = true,
  frameScale = 0.5,
  resetToken = 0,
  renderingPaused = false,
  showCurve = true,
  showSamples = false,
  showAxes = true,
  showGrid = true,
  curvatureComb: curvatureCombProp = EMPTY_OVERLAY,
  evolutePoints: evolutePointsProp = EMPTY_OVERLAY,
  osculatingCircle = null,
  evidencePlanes: evidencePlanesProp = EMPTY_OVERLAY,
  controlPoints: controlPointsProp = EMPTY_OVERLAY,
  constructionLevels: constructionLevelsProp = EMPTY_OVERLAY,
  knotPoints: knotPointsProp = EMPTY_OVERLAY,
  weights: weightsProp = EMPTY_OVERLAY,
  analysisMarkers: analysisMarkersProp = EMPTY_OVERLAY,
  contact = null,
  sectionFill = null,
  tubePreview = null,
  onSelectSample,
}) => {
  const frameGlyphs = frameGlyphsProp.length ? frameGlyphsProp : EMPTY_OVERLAY;
  const curvatureComb = curvatureCombProp.length ? curvatureCombProp : EMPTY_OVERLAY;
  const evolutePoints = evolutePointsProp.length ? evolutePointsProp : EMPTY_OVERLAY;
  const evidencePlanes = evidencePlanesProp.length ? evidencePlanesProp : EMPTY_OVERLAY;
  const controlPoints = controlPointsProp.length ? controlPointsProp : EMPTY_OVERLAY;
  const constructionLevels = constructionLevelsProp.length ? constructionLevelsProp : EMPTY_OVERLAY;
  const knotPoints = knotPointsProp.length ? knotPointsProp : EMPTY_OVERLAY;
  const weights = weightsProp.length ? weightsProp : EMPTY_OVERLAY;
  const analysisMarkers = analysisMarkersProp.length ? analysisMarkersProp : EMPTY_OVERLAY;
  const onSelectSampleRef = useRef(onSelectSample);
  const onSelectCurveRef = useRef(onSelectCurve);onSelectCurveRef.current=onSelectCurve;
  useEffect(() => { onSelectSampleRef.current = onSelectSample; }, [onSelectSample]);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const renderResources = useRef<{ renderer: THREE.WebGLRenderer; materials: ReturnType<typeof createCurveMaterials> } | null>(null);
  const invalidateView = useRef<(() => void) | null>(null);
  const paused = useRef(renderingPaused);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const fitSceneRef = useRef<(() => void) | null>(null);
  const contactGroup = useRef<THREE.Group | null>(null);
  const currentContact = useRef(contact);
  currentContact.current = contact;
  const sectionFillGroup = useRef<THREE.Group | null>(null);
  const currentSectionFill = useRef(sectionFill);
  currentSectionFill.current = sectionFill;
  const probeOverlay = useRef<ReturnType<typeof createProbeOverlay> | null>(null);
  const currentProbe = useRef<ProbeOverlay>({ glyph: probeGlyph, circle: osculatingCircle });
  currentProbe.current = { glyph: probeGlyph, circle: osculatingCircle };
  const [viewerRevision, setViewerRevision] = useState(0);
  const [viewMode, setViewMode] = useState<"free" | CameraOrientation>("free");
  const [orbitLocked, setOrbitLocked] = useState(false);
  const [contactViewControls, setContactViewControls] = useState(false);

  const handleGizmoOrbit = useCallback((deltaX: number, deltaY: number) => {
    if (orbitLocked) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls || !orbitCameraAroundTarget(camera, controls, deltaX, deltaY)) return;
    setViewMode((current) => (current === "free" ? current : "free"));
  }, [orbitLocked]);

  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    controls.enableRotate = !orbitLocked;
    if (viewMode !== "free") applyCameraOrientation(camera, controls, controls.target.clone(), camera.position.distanceTo(controls.target) * 0.5, viewMode);
  }, [orbitLocked, viewMode, viewerRevision]);

  useEffect(() => {
    setViewMode("free");
    setOrbitLocked(false);
  }, [resetToken]);

  useEffect(() => {
    paused.current = renderingPaused;
    if (!renderingPaused) invalidateView.current?.();
  }, [renderingPaused]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: viewerGpuPreference() });
    observeViewerRenderer(renderer, "Curve viewer");
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(2, host.clientWidth), Math.max(2, host.clientHeight));
    renderer.setClearColor(0xf8fafc, 1);
    host.appendChild(renderer.domElement);
    const materials = createCurveMaterials();
    renderResources.current = { renderer, materials };
    return () => {
      renderResources.current = null;
      for (const material of materials.all) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current, resources = renderResources.current;
    if (!host || !resources) return;
    const { renderer, materials } = resources;
    const width = Math.max(2, host.clientWidth);
    const height = Math.max(2, host.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    const contactOverlay = new THREE.Group();
    contactGroup.current = contactOverlay;
    scene.add(contactOverlay);
    drawContact(contactOverlay, currentContact.current, frameScale);
    const fillOverlay = new THREE.Group();
    sectionFillGroup.current = fillOverlay;
    scene.add(fillOverlay);
    drawSectionFill(fillOverlay, currentSectionFill.current);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 5000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    configureOrbitControlsForTouch(controls);
    cameraRef.current = camera;
    controlsRef.current = controls;
    setViewerRevision((revision) => revision + 1);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.75);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const fitPoints: THREE.Vector3[] = [];
    const sampleSegments = curveRenderSegments(samples);
    const sampleEntries = sampleSegments.flat();
    const curveSegments = sampleSegments.map(segment => segment.map(entry => vecFrom(entry.point)));
    const curvePoints = curveSegments.flat();
    const completeCurve = samples.length > 1 && sampleEntries.length === samples.length;
    curvePoints.forEach((point) => fitPoints.push(point.clone()));

    const visualGroup = new THREE.Group();
    scene.add(visualGroup);
    for (const other of otherCurves) {
      const segments: THREE.Vector3[][] = [[]];
      for (const sample of other.samples) {
        if (finiteVec(sample)) { const point=vecFrom(sample);segments.at(-1)!.push(point);fitPoints.push(point.clone()); }
        else if (segments.at(-1)!.length) segments.push([]);
      }
      for (const points of segments) {
        if(points.length<2)continue;
        const geometry=new THREE.BufferGeometry().setFromPoints(other.closed&&segments.length===1?[...points,points[0]]:points);
        visualGroup.add(new THREE.Line(geometry,new THREE.LineBasicMaterial({color:other.selected?0xea580c:other.color,transparent:true,opacity:other.selected?1:.75})));
      }
    }

    const finiteControls = controlPoints.filter(finiteVec).map(vecFrom);
    if (finiteControls.length) {
      if (finiteControls.length >= 2) visualGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(finiteControls),
        new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 0.08, gapSize: 0.05, transparent: true, opacity: 0.85 })
      ));
      visualGroup.add(new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(finiteControls),
        new THREE.PointsMaterial({ color: 0xdc2626, size: Math.max(0.045, frameScale * 0.13), sizeAttenuation: true })
      ));
      finiteControls.forEach((point, index) => {
        fitPoints.push(point.clone());
        const weight = weights[index] ?? 1;
        if (Math.abs(weight - 1) <= 1e-8) return;
        const handle = point.clone().add(new THREE.Vector3(0, 0, Math.max(0.03, frameScale * 0.3) * (weight - 1)));
        visualGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([point, handle]), new THREE.LineBasicMaterial({ color: 0xea580c })));
        visualGroup.add(new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.012, frameScale * 0.045), 10, 8), new THREE.MeshBasicMaterial({ color: 0xea580c })).translateX(handle.x).translateY(handle.y).translateZ(handle.z));
        fitPoints.push(handle);
      });
    }

    constructionLevels.forEach((level, levelIndex) => {
      const points = level.filter(finiteVec).map(vecFrom);
      if (points.length < 2) return;
      visualGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: levelIndex % 2 ? 0x7c3aed : 0x0891b2, transparent: true, opacity: 0.55 })));
      points.forEach((point) => fitPoints.push(point.clone()));
    });

    const finiteKnots = knotPoints.filter(finiteVec).map(vecFrom);
    if (finiteKnots.length) visualGroup.add(new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(finiteKnots),
      new THREE.PointsMaterial({ color: 0xf59e0b, size: Math.max(0.035, frameScale * 0.1), sizeAttenuation: true })
    ));

    if (showCurve) for (const [segmentIndex, points] of curveSegments.entries()) {
      if (points.length < 2) continue;
      const closes = closed && completeCurve;
      const curveGeometry = new THREE.BufferGeometry().setFromPoints(closes ? [...points, points[0]] : points);
      const colored = sampleColors?.length === samples.length;
      if (colored) {
        const entries = sampleSegments[segmentIndex];
        const colors = (closes ? [...entries, entries[0]] : entries).flatMap(({ index }) => {
          const color = new THREE.Color(sampleColors[index]);
          return [color.r, color.g, color.b];
        });
        curveGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      }
      visualGroup.add(new THREE.Line(curveGeometry, colored ? materials.coloredLine : materials.line));
    }

    if (showSamples && curvePoints.length) {
      const sampleGeometry = new THREE.BufferGeometry().setFromPoints(curvePoints);
      const sampleMaterial = new THREE.PointsMaterial({ color: 0x7c3aed, size: Math.max(0.025, frameScale * 0.08), sizeAttenuation: true });
      visualGroup.add(new THREE.Points(sampleGeometry, sampleMaterial));
    }

    if (tubePreview && completeCurve && curvePoints.length >= 2 && Number.isFinite(tubePreview.radius) && tubePreview.radius > 0) {
      const path = new THREE.CatmullRomCurve3(curvePoints, closed, "centripetal");
      const geometry = new THREE.TubeGeometry(path, Math.min(512, Math.max(16, curvePoints.length * 2)), tubePreview.radius, 8, closed);
      visualGroup.add(new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({ color: tubePreview.color ?? 0x14b8a6, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })));
    }

    for (const marker of analysisMarkers) {
      if (!finiteVec(marker.point)) continue;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.018, frameScale * 0.07), 12, 8), new THREE.MeshStandardMaterial({ color: marker.color ?? 0xdc2626, emissive: marker.color ?? 0xdc2626, emissiveIntensity: 0.18 }));
      mesh.position.copy(vecFrom(marker.point)); visualGroup.add(mesh); fitPoints.push(mesh.position.clone());
    }

    const combPoints: THREE.Vector3[] = [];
    for (const segment of curvatureComb) {
      if (!finiteVec(segment[0]) || !finiteVec(segment[1])) continue;
      combPoints.push(vecFrom(segment[0]), vecFrom(segment[1]));
    }
    const addSegments = (points: THREE.Vector3[], material: THREE.LineBasicMaterial) => {
      if (points.length) visualGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material));
    };
    addSegments(combPoints, materials.comb);

    const evolute = evolutePoints.filter(finiteVec).map(vecFrom);
    if (evolute.length >= 2) {
      visualGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(evolute),
        new THREE.LineBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.8 })
      ));
    }

    for (const plane of evidencePlanes) {
      if (!finiteVec(plane.point) || !finiteVec(plane.normal)) continue;
      const normal = safeUnit(plane.normal);
      if (!normal) continue;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(0.2, frameScale * 1.5), Math.max(0.2, frameScale * 1.5)),
        new THREE.MeshBasicMaterial({ color: plane.color, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
      );
      mesh.position.copy(vecFrom(plane.point));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      visualGroup.add(mesh);
    }

    const tangentPoints: THREE.Vector3[] = [], normalPoints: THREE.Vector3[] = [], binormalPoints: THREE.Vector3[] = [];
    const addGlyphSegment = (origin: THREE.Vector3, direction: CurveViewerVec3 | null | undefined, points: THREE.Vector3[]) => {
      const dir = safeUnit(direction);
      if (!dir) return;
      const tip = origin.clone().addScaledVector(dir, Math.max(1e-6, frameScale));
      points.push(origin, tip);
      fitPoints.push(tip);
    };

    for (const glyph of frameGlyphs) {
      if (!finiteVec(glyph.point)) continue;
      const origin = vecFrom(glyph.point);
      fitPoints.push(origin.clone());
      if (showTangent) addGlyphSegment(origin, glyph.tangent, tangentPoints);
      if (showNormal) addGlyphSegment(origin, glyph.normal, normalPoints);
      if (showBinormal) addGlyphSegment(origin, glyph.binormal, binormalPoints);
    }
    addSegments(tangentPoints, materials.glyph.tangent);
    addSegments(normalPoints, materials.glyph.normal);
    addSegments(binormalPoints, materials.glyph.binormal);

    const overlay = createProbeOverlay(scene, frameScale, showTangent, showNormal, showBinormal, materials.marker);
    probeOverlay.current = overlay;
    overlay.update(currentProbe.current);
    const staticBounds = new THREE.Box3().setFromPoints(fitPoints);
    const fitBounds = () => {
      const box = staticBounds.clone();
      for (const point of overlay.points()) box.expandByPoint(point);
      if (box.isEmpty()) {
        box.min.set(-1, -1, -1);
        box.max.set(1, 1, 1);
      }
      return { fitCenter: box.getCenter(new THREE.Vector3()), fitRadius: Math.max(1.5, box.getSize(new THREE.Vector3()).length() * 0.5) };
    };
    const { fitRadius } = fitBounds();

    if (showAxes) {
      const axisHelper = new THREE.AxesHelper(fitRadius * 0.85);
      visualGroup.add(axisHelper);
    }

    const gridSize = Math.max(2, Math.ceil(fitRadius * 2.5));
    const grid = new THREE.GridHelper(gridSize, 20, 0x94a3b8, 0xcbd5e1);
    if (dimension === 2) {
      grid.rotation.x = Math.PI / 2;
    }
    if (showGrid) visualGroup.add(grid);

    const updateClipping = (radius: number) => {
      camera.near = Math.max(0.001, radius / 150);
      camera.far = Math.max(100, radius * 80);
      camera.updateProjectionMatrix();
    };

    const refitCamera = () => {
      const { fitCenter, fitRadius } = fitBounds();
      updateClipping(fitRadius);
      if (dimension === 2) {
        camera.position.set(fitCenter.x, fitCenter.y, fitCenter.z + fitRadius * 2.6);
        camera.up.set(0, 1, 0);
      } else {
        camera.position.set(fitCenter.x + fitRadius * 1.65, fitCenter.y + fitRadius * 1.15, fitCenter.z + fitRadius * 1.45);
        camera.up.set(0, 1, 0);
      }
      controls.target.copy(fitCenter);
      camera.lookAt(fitCenter);
      controls.update();
    };
    refitCamera();
    fitSceneRef.current = () => {
      const { fitCenter, fitRadius } = fitBounds();
      updateClipping(fitRadius);
      const viewDirection = camera.position.clone().sub(controls.target);
      if (viewDirection.lengthSq() < 1e-8) viewDirection.set(1, 0.85, 1.12);
      viewDirection.normalize();
      camera.position.copy(fitCenter).addScaledVector(viewDirection, fitRadius * 2.6);
      controls.target.copy(fitCenter);
      camera.lookAt(fitCenter);
      controls.update();
    };

    const handleControlsStart = () => {
      if (controls.enableRotate) setViewMode("free");
    };
    controls.addEventListener("start", handleControlsStart);

    const disposeTouchGestures = installViewerTouchGestures(renderer.domElement, {
      onDoubleTap: refitCamera,
    });
    const handleClick = (event: MouseEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      const px = event.clientX - bounds.left;
      const py = event.clientY - bounds.top;
      let bestIndex = -1;
      let bestDistance = Number.POSITIVE_INFINITY;
      let otherId:string|null=null;
      for(const other of otherCurves)for(const p of other.samples.filter(finiteVec)){
        const projected=vecFrom(p).project(camera),x=(projected.x*.5+.5)*bounds.width,y=(-projected.y*.5+.5)*bounds.height;
        const distance=Math.hypot(x-px,y-py);if(distance<bestDistance){bestDistance=distance;otherId=other.id;}
      }
      curvePoints.forEach((point, index) => {
        const projected = point.clone().project(camera);
        const x = (projected.x * 0.5 + 0.5) * bounds.width;
        const y = (-projected.y * 0.5 + 0.5) * bounds.height;
        const distance = Math.hypot(x - px, y - py);
        if (distance < bestDistance) { bestDistance = distance; bestIndex = sampleEntries[index].index; otherId=null; }
      });
      if(otherId&&bestDistance<=18){onSelectCurveRef.current?.(otherId);return;}
      if (bestIndex >= 0 && bestDistance <= 24) onSelectSampleRef.current?.(bestIndex);
    };
    renderer.domElement.addEventListener("click", handleClick);

    let animationFrame = 0;
    const invalidate = () => {
      if (animationFrame || paused.current) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        if (paused.current) return;
        controls.update();
        renderer.render(scene, camera);
      });
    };
    invalidateView.current = invalidate;
    // Damping schedules the next frame through the controls' change event.
    controls.addEventListener("change", invalidate);
    invalidate();

    const currentSize = renderer.getSize(new THREE.Vector2());
    const resize = () => {
      const nextWidth = Math.max(2, host.clientWidth);
      const nextHeight = Math.max(2, host.clientHeight);
      if (currentSize.x === nextWidth && currentSize.y === nextHeight) return;
      currentSize.set(nextWidth, nextHeight);
      renderer.setSize(nextWidth, nextHeight);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      invalidate();
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    const capture = (event: Event) => {
      const request = event as CustomEvent<{ onCapture: (image: string | null) => void }>;
      try { renderer.render(scene, camera); request.detail.onCapture(renderer.domElement.toDataURL("image/png")); }
      catch { request.detail.onCapture(null); }
    };
    host.addEventListener("math3d:capture-curve-report", capture);

    return () => {
      host.removeEventListener("math3d:capture-curve-report", capture);
      window.cancelAnimationFrame(animationFrame);
      if (invalidateView.current === invalidate) invalidateView.current = null;
      resizeObserver.disconnect();
      disposeTouchGestures();
      renderer.domElement.removeEventListener("click", handleClick);
      controls.removeEventListener("start", handleControlsStart);
      controls.removeEventListener("change", invalidate);
      if (cameraRef.current === camera) cameraRef.current = null;
      if (controlsRef.current === controls) controlsRef.current = null;
      fitSceneRef.current = null;
      contactGroup.current = null;
      sectionFillGroup.current = null;
      probeOverlay.current = null;
      disposeOrbitControls(controls);
      disposeSceneObjects(scene, materials.all);
    };
  }, [
    otherCurves,
    samples,
    sampleColors,
    dimension,
    closed,
    frameGlyphs,
    showTangent,
    showNormal,
    showBinormal,
    frameScale,
    resetToken,
    showCurve,
    showSamples,
    showAxes,
    showGrid,
    curvatureComb,
    evolutePoints,
    evidencePlanes,
    controlPoints,
    constructionLevels,
    knotPoints,
    weights,
    analysisMarkers,
    tubePreview?.radius,
    tubePreview?.color,
  ]);

  useEffect(() => {
    probeOverlay.current?.update({ glyph: probeGlyph, circle: osculatingCircle });
    invalidateView.current?.();
  }, [probeGlyph, osculatingCircle]);

  useEffect(() => {
    // Keep the current camera when the user selects a different candidate.
    if (contactGroup.current) drawContact(contactGroup.current, contact, frameScale);
    invalidateView.current?.();
    if (!contact) setContactViewControls(false);
  }, [contact, frameScale]);

  useEffect(() => {
    if (sectionFillGroup.current) drawSectionFill(sectionFillGroup.current, sectionFill);
    invalidateView.current?.();
  }, [sectionFill]);

  return (
    <div data-testid="curve-scene-viewer" data-visible-curves={otherCurves.length+(showCurve&&samples.length?1:0)}
      data-section-fill-triangles={sectionFill ? sectionFill.indices.length / 3 : undefined}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 280 }}>
      <div data-testid="curve-viewer-canvas" ref={hostRef} style={{ width: "100%", height: "100%" }} />
      {contact && <div data-testid="curve-viewer-contact" className="curve-contact-legend"
        data-point-a={[contact.a.x, contact.a.y, contact.a.z].join(",")}
        data-point-b={[contact.b.x, contact.b.y, contact.b.z].join(",")} data-has-gap={hasContactGap(contact)}>
        {hasContactGap(contact) ? <><span style={{color:"#0f766e"}}>A (teal)</span>{" · "}<span style={{color:"#c2410c"}}>B (orange)</span></>
          : <span style={{color:"#0f766e"}}>Contact A and B</span>}
      </div>}
      {contact && !contactViewControls && <button type="button" className="curve-contact-view-controls"
        onClick={() => setContactViewControls(true)}>View controls</button>}
      {(!contact || contactViewControls) && <div
        style={{
          position: "absolute",
          left: 12,
          bottom: 12,
          zIndex: 2,
          borderRadius: 11,
          background: "linear-gradient(150deg, rgba(250,252,255,0.95), rgba(226,236,247,0.92))",
          border: "1px solid rgba(134,153,179,0.52)",
          boxShadow: "0 10px 18px rgba(30,45,70,0.16), inset 0 1px 1px rgba(255,255,255,0.8)",
          padding: "7px 7px 6px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
          width: 146,
          fontFamily: "\"Avenir Next\", \"Segoe UI\", \"Trebuchet MS\", \"Noto Sans\", sans-serif",
          color: "#233042",
          userSelect: "none",
        }}
      >
        <div style={{ padding: "0 2px", display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: "0.12em", fontWeight: 700, color: "#6a7483" }}>View</span>
          <span title={orbitLocked ? "Orbit lock is on" : "Current camera orientation"} style={{ fontSize: 9, fontWeight: 700, color: orbitLocked ? "#1d4ed8" : "#526174", whiteSpace: "nowrap" }}>
            {viewMode === "free" ? "Free" : CAMERA_ORIENTATION_LABEL[viewMode]}
          </span>
        </div>
        <AxisGizmo
          size={132}
          activeView={viewMode}
          getMainCamera={() => cameraRef.current}
          onSelectView={(orientation) => setViewMode(orientation)}
          onFitScene={() => fitSceneRef.current?.()}
          onOrbit={handleGizmoOrbit}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            aria-pressed={orbitLocked}
            title={orbitLocked ? "Unlock orbit" : "Lock orbit"}
            onClick={() => setOrbitLocked((locked) => !locked)}
            style={{ flex: 1, height: 28, borderRadius: 7, border: `1px solid ${orbitLocked ? "#2962d9" : "rgba(128,146,171,0.58)"}`, background: orbitLocked ? "rgba(227,239,255,0.95)" : "rgba(255,255,255,0.87)", color: orbitLocked ? "#1d4ed8" : "#495669", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
          >
            {orbitLocked ? "Orbit locked" : "Lock orbit"}
          </button>
          <button
            type="button"
            title="Fit curve to the current view"
            onClick={() => fitSceneRef.current?.()}
            style={{ width: 39, height: 28, borderRadius: 7, border: "1px solid rgba(128,146,171,0.58)", background: "rgba(255,255,255,0.87)", color: "#495669", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
          >
            Fit
          </button>
        </div>
        {contact && <button type="button" onClick={() => setContactViewControls(false)}>Hide view controls</button>}
      </div>}
    </div>
  );
};
