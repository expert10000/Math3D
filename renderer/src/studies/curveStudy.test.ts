import { expect, test } from "vitest";
import type { Curve3D } from "@math3d/core";
import { BoxGeometry } from "three";
import { buildGuidedCurveSweep, curveStudy, curveStudyProbe, curveProfile, frameQuality, integratedCurveProfile, recordedChordProbe, recordedStations } from "./curveStudy";
import { adaptCurveDefinition } from "../curveAnalysis/infrastructure";
import { restoreCurveReportSource } from "../curveAnalysis/curveReportExecution";
import { runMeshStudy, sectionPath } from "./meshStudyModel";
import { buildSurfaceMeshFromGeometry } from "../mesh/surfaceMesh";

test("links section vertices by distance including one closing edge and masks undefined turns", () => {
  const box = recordedStations([[0,0], [2,0], [2,1], [0,1], [0,0]], true);
  expect(box.total).toBe(6);
  expect(box.fractions[1]).toBeCloseTo(1/3);
  expect(box.turns).toEqual([90, 90, 90, 90, 90]);
  expect(recordedChordProbe(box, .25)).toEqual({ distance: 1.5, point: { x: 1.5, y: 0, z: 0 } });
  expect(recordedChordProbe(box, .5)).toEqual({ distance: 3, point: { x: 2, y: 1, z: 0 } });
  expect(recordedChordProbe(box, 1).point).toEqual({ x: 0, y: 0, z: 0 });
  const open = recordedStations([[0,0], [1,0], [1,0], [1,1], [1,1,1]], false);
  expect(open.turns).toEqual([null, null, null, 90, null]);
  expect(() => recordedStations([[0,0],[0,0]], false)).toThrow(/length/);
});

test("constructs a portable recorded sweep with indexed Mesh face provenance", () => {
  const definition = adaptCurveDefinition({ id: "recorded-bend", label: "Recorded bend", revision: 3, representation: "polyline", dimension: 3,
    domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, points: [[0, 0, 0], [2, 0, 0], [2, 1, 0]],
    units: { position: "mm", parameter: "unitless", angle: "rad" },
  });
  const portable = structuredClone({ kind: "definition", definition } as const);
  const curve = restoreCurveReportSource(portable)!;
  const swept = buildGuidedCurveSweep(curve, definition, { longitudinalResolution: 16, radialResolution: 8, framePolicy: "bishop" });
  expect(swept.payload.identity).toMatchObject({ sourceCurveRevision: 3, sourceCurveFingerprint: definition.fingerprint, sourceFidelity: "sampled" });
  expect(swept.payload.correspondence.state).toBe("complete");
  expect(swept.mesh.indices?.length).toBeGreaterThan(16 * 8 * 2 * 3);
  expect(swept.mesh.positions.every(Number.isFinite)).toBe(true);
});

test("rejects a recorded reversal between sweep samples", () => {
  const definition = adaptCurveDefinition({ id: "recorded-retrace", label: "Recorded retrace", revision: 1,
    representation: "polyline", dimension: 3, domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false },
    points: [[0,0,0], [1,0,0], [2,0,0], [1.5,0,0], [3,0,0], [4,0,0]],
  });
  const curve = restoreCurveReportSource({ kind: "definition", definition })!;
  const settings = { longitudinalResolution: 2, radialResolution: 6 };
  for (const outputMode of ["tube", "ribbon"] as const)
    expect(() => buildGuidedCurveSweep(curve, definition, { ...settings, outputMode })).toThrow(/reverses at source parameter 0\.4/);
});

test("constructs a recorded sweep from the central section of a subdivided box", () => {
  const box = new BoxGeometry(1.8, 1.8, 1.8, 10, 10, 10);
  const source = buildSurfaceMeshFromGeometry(box, "Box", { kind: "polyhedronPreset", id: "mesh_box", label: "Box" }, { mergeVertices: true });
  const slice = runMeshStudy({ stage: "slice", axis: "z", fraction: .5, source });
  if (slice.stage !== "slice") throw Error("Expected a section result.");
  const path = sectionPath(slice, 0)!;
  expect(path.closed).toBe(true);
  const definition = adaptCurveDefinition({ id: "box-section", label: "Box section", revision: 1,
    representation: "polyline", dimension: 3, domain: { parameter: "u", min: 0, max: 1, closed: path.closed, periodic: path.closed },
    points: path.points.map(({ x, y, z }) => [x, y, z]),
  });
  const curve = restoreCurveReportSource({ kind: "definition", definition })!;
  const swept = buildGuidedCurveSweep(curve, definition, { longitudinalResolution: 96, radialResolution: 12 });
  expect(swept.payload.correspondence.state).toBe("complete");
  expect(swept.payload.geometry.positions.every(Number.isFinite)).toBe(true);
});

test.each([0, .2])("compares analytic circular and helical frames at pitch %s", pitch => {
  const curve: Curve3D = {
    id: "helix", name: "Helix", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: 0, tMax: 2 * Math.PI, closed: !pitch, periodic: !pitch },
    eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: pitch * t }),
    derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: pitch }),
    secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
  };
  const result = curveStudy(curve, 128, pitch ? "helix3d" : "circle2d");
  const probe = curveStudyProbe(curve, .731)!;
  expect(probe.t).toBeCloseTo(.731 * 2 * Math.PI, 14);
  expect(probe.position.z).toBeCloseTo(pitch * probe.t, 14);
  expect(probe.curvature).toBeCloseTo(1 / (1 + pitch * pitch), 12);
  expect(result.field.points.some(row => row.t === probe.t)).toBe(false);
  expect(curveStudyProbe({ ...curve, domain: { ...curve.domain, includeMin: false } }, 0)).toBeNull();
  expect(result.errors!.curvature).toBeLessThan(1e-10);
  expect(result.errors!.torsion).toBeLessThan(1e-3);
  expect(result.errors!.length).toBeLessThan(.001);
  expect(result.singular).toHaveLength(0);
  const profile = integratedCurveProfile(result, "revision", "mm");
  const factor = 2 * Math.PI / Math.hypot(1, pitch);
  expect(profile.series[0].values.at(-1)).toBeCloseTo(factor, 2);
  expect(profile.series[1].values.at(-1)).toBeCloseTo(pitch * factor, 2);
  const p = result.field.points[45];
  const circle = p.evidence.osculatingCircle;
  expect(circle?.radius).toBeCloseTo(1 + pitch * pitch, 8);
  expect(circle?.center.x).toBeCloseTo(-pitch * pitch * p.position.x, 8);
  expect(circle?.center.y).toBeCloseTo(-pitch * pitch * p.position.y, 8);
  const quality = frameQuality({ tangent: p.tangent, normal: p.frenetNormal, binormal: p.frenetBinormal });
  expect(quality?.residual).toBeLessThan(1e-8);
  expect(quality?.determinant).toBeCloseTo(1);
  expect(result.field.points.every(p => p.frenetDefined)).toBe(true);
  expect(curveStudy(curve, 32).length).toBeLessThan(result.length);
});

test("a semicubical cusp creates a gap in both differential series", () => {
  const result = curveStudy({
    id: "cusp", name: "Cusp", kind: "parametric", family: "parametric", dimension: 2,
    domain: { tMin: -1, tMax: 1, closed: false, periodic: false },
    eval: t => ({ x: t*t, y: t**3 }),
    derivative: t => ({ x: 2*t, y: 3*t*t }), secondDerivative: t => ({ x: 2, y: 6*t }),
  }, 64);
  expect(result.singular).toEqual([32]);
  expect(curveProfile(result, "r1", "mm").series.map(s => s.values[32])).toEqual([null, null]);
  expect(result.field.points[32].frenetDefined).toBe(false);
  expect(result.field.points[32].evidence.osculatingCircle).toBeNull();
  expect(integratedCurveProfile(result, "r1", "mm").series[0].values.at(-1)).toBeNull();
  expect(frameQuality({ normal: null })).toBeNull();
});

test.each([1e-6, 1, 1e6])("resolves the same helical geometry at position scale %s", scale => {
  const pitch = .2;
  const curve: Curve3D = {
    id: "scaled-helix", name: "Scaled helix", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: 0, tMax: 2 * Math.PI, closed: false, periodic: false },
    eval: t => ({ x: scale * (4 + Math.cos(t)), y: scale * (3 + Math.sin(t)), z: scale * (7 + pitch * t) }),
    derivative: t => ({ x: -scale * Math.sin(t), y: scale * Math.cos(t), z: scale * pitch }),
    secondDerivative: t => ({ x: -scale * Math.cos(t), y: -scale * Math.sin(t), z: 0 }),
    thirdDerivative: t => ({ x: scale * Math.sin(t), y: -scale * Math.cos(t), z: 0 }),
  };
  const result = curveStudy(curve, 128);
  for (const point of result.field.points) {
    expect(point.frenetDefined).toBe(true);
    expect(point.curvature! * scale).toBeCloseTo(1 / 1.04, 12);
    expect(point.torsion! * scale).toBeCloseTo(pitch / 1.04, 12);
    expect(point.radiusOfCurvature! / scale).toBeCloseTo(1.04, 12);
  }
  const exactLength = 2 * Math.PI * Math.sqrt(1.04);
  const coarseError = exactLength - curveStudy(curve, 32).length / scale;
  const fineError = exactLength - result.length / scale;
  expect(fineError).toBeGreaterThan(0);
  expect(coarseError / fineError).toBeCloseTo(16, 1);
});

test("a missing point interrupts a sampled line without discarding its valid stations", () => {
  const curve: Curve3D = {
    id: "line", name: "Line", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: 0, tMax: 1, closed: false, periodic: false },
    eval: t => ({ x: 2 * t, y: 0, z: 0 }),
    derivative: () => ({ x: 2, y: 0, z: 0 }),
    secondDerivative: () => ({ x: 0, y: 0, z: 0 }),
  };
  const line = curveStudy(curve, 8);
  expect(line.length).toBe(2);
  expect(line.completeLength).toBe(true);
  expect(line.field.points.every(p => p.evidence.osculatingCircle === null)).toBe(true);
  const incomplete = curveStudy({ ...curve, eval: t => {
    if (t === .5) throw Error("Undefined position");
    return curve.eval(t);
  } }, 8);
  expect(incomplete.singular).toEqual([4]);
  expect(incomplete.completeLength).toBe(false);
  expect(incomplete.length).toBe(1.5);
  expect(curveProfile(incomplete, "r1", "mm").series[0].values[4]).toBeNull();
  expect(integratedCurveProfile(incomplete, "r1", "mm").series[0].values.at(-1)).toBeNull();
});
