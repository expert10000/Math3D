import { describe, expect, it } from "vitest";
import type { Curve3D } from "@math3d/core";
import { checkSolid } from "@math3d/core";
import { polylineCurve } from "./curveInteroperability";
import { adaptCoreCurveDefinition } from "./adapters";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import { checkedCurveMeshStations } from "./curveMeshStationBinding";
import { adaptCurveDefinition } from "./infrastructure";
import {
  DEFAULT_CURVE_MESH_SETTINGS,
  createCurveMeshRecord,
  createDerivedCurveMesh,
  curveMeshToSurfaceMesh,
  detachCurveMeshRecord,
  extractMeshCurves,
  fitExtractedMeshCurve,
  freezeCurveMeshRecord,
  mapCurveSelectionToMesh,
  mapMeshSelectionToCurve,
  markCurveMeshStale,
  regenerateCurveMeshRecord,
  type CurveMeshOutputMode,
} from "./curveMesh";

const helix: Curve3D = {
  id: "helix", name: "Helix", kind: "parametric", family: "parametric", dimension: 3,
  domain: { tMin: 0, tMax: 2 * Math.PI, closed: false, periodic: false },
  eval: (t) => ({ x: Math.cos(t), y: Math.sin(t), z: t / Math.PI }),
  derivative: (t) => ({ x: -Math.sin(t), y: Math.cos(t), z: 1 / Math.PI }),
  secondDerivative: (t) => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
};

const definition = adaptCurveDefinition({
  id: "helix", revision: 7, label: "Helix", representation: "parametric", dimension: 3,
  expressions: { x: "cos(t)", y: "sin(t)", z: "t/pi" },
  domain: { parameter: "t", min: 0, max: 2 * Math.PI, closed: false, periodic: false },
  units: { position: "mm", parameter: "rad" },
});

const quadMesh: SurfaceMeshData = {
  label: "Open quad",
  positions: new Float32Array([-1, -1, -1, 1, -1, 1, 1, 1, 1, -1, 1, -1]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  source: { kind: "csg" },
};

describe("provenance-linked CurveMesh workflows", () => {
  it("orients the tube outward with consistent caps and honors either open setting", () => {
    const curve: Curve3D = { ...helix, eval: t => ({ x: 0, y: 0, z: t }),
      derivative: () => ({ x: 0, y: 0, z: 1 }),
      secondDerivative: () => { throw Error("Bishop transport needs only a tangent"); } };
    const settings = { longitudinalResolution: 8, radialResolution: 4, tubeRadius: .5 };
    const mesh = createDerivedCurveMesh({ definition, curve, settings });
    const report = checkSolid({ positions: mesh.geometry.positions, indices: mesh.geometry.indices! });
    expect(report.status).toBe("valid");
    expect(report.volume).toBeCloseTo(Math.PI, 5);
    for (const change of [{ caps: false }, { boundaryPolicy: "open" as const }]) {
      const open = createDerivedCurveMesh({ definition, curve, settings: { ...settings, ...change } });
      expect(open.faceCount).toBe(64);
      expect(open.identity.settings).toMatchObject({ caps: false, boundaryPolicy: "open" });
    }
  });

  it("transports discrete frames around polyline corners without claiming Frenet data", () => {
    const curve = polylineCurve({ id: "corners", name: "Corners", closed: true,
      points: [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1},{x:0,y:0}] });
    const def = adaptCoreCurveDefinition(curve);
    const payload = createDerivedCurveMesh({ definition: def, curve, settings: { longitudinalResolution: 16, radialResolution: 6 } });
    expect(payload.warnings.join(" ")).toMatch(/chord/i);
    expect(payload.geometry.positions.every(Number.isFinite)).toBe(true);
    expect(checkSolid({ positions: payload.geometry.positions, indices: payload.geometry.indices! }).status).toBe("valid");
    expect(() => createDerivedCurveMesh({ definition: def, curve, settings: { framePolicy: "frenet" } })).toThrow(/Frenet/);
  });

  it("generates every output variant with finite geometry and retained parameter correspondence", () => {
    const modes: CurveMeshOutputMode[] = ["points", "polyline", "tube", "ribbon", "swept-profile", "frame-glyphs"];
    for (const outputMode of modes) {
      const payload = createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode, longitudinalResolution: 12, radialResolution: 6 } });
      expect(payload.identity).toMatchObject({ sourceCurveId: "helix", sourceCurveRevision: 7, sourceFidelity: "parametric", sourceUnits: { position: "mm", parameter: "rad" }, variant: outputMode, state: "live-current" });
      expect(payload.vertexCount).toBeGreaterThan(0);
      expect([...payload.geometry.positions].every(Number.isFinite)).toBe(true);
      expect(payload.correspondence.state).toBe("complete");
      expect(payload.correspondence.sourceParameters).toHaveLength(payload.vertexCount);
      expect(payload.navigation.openCurveSource).toEqual({ curveId: "helix", curveRevision: 7 });
    }
  });

  it("keeps total Bishop ribbon twist independent of resolution", () => {
    const line: Curve3D = { ...helix, domain: { tMin: 0, tMax: 1 }, eval: t => ({ x: 0, y: 0, z: t }),
      derivative: () => ({ x: 0, y: 0, z: 1 }), secondDerivative: () => ({ x: 0, y: 0, z: 0 }) };
    const ends = [2, 4, 8, 32].map(longitudinalResolution => {
      const mesh = createDerivedCurveMesh({ definition, curve: line, settings: { outputMode: "ribbon", longitudinalResolution, twist: Math.PI / 2 } });
      return Array.from(mesh.geometry.positions.slice(-6, -3));
    });
    for (const end of ends) end.forEach((value, axis) => expect(value).toBeCloseTo(ends[0][axis], 7));
    expect(ends[0][0]).toBeCloseTo(0, 7);
    expect(Math.abs(ends[0][1])).toBeCloseTo(DEFAULT_CURVE_MESH_SETTINGS.ribbonWidth / 2, 7);
  });

  it("welds a closed tube without duplicate seam rings or zero-area triangles", () => {
    const circle: Curve3D = { ...helix, domain: { tMin: 0, tMax: 2 * Math.PI, closed: true }, eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: 0 }),
      derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: 0 }), secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }) };
    const mesh = createDerivedCurveMesh({ definition, curve: circle, settings: { longitudinalResolution: 8, radialResolution: 4, seamPolicy: "weld", framePolicy: "frenet" } });
    expect(mesh.vertexCount).toBe(32); expect(mesh.faceCount).toBe(64);
    expect(Math.max(...mesh.correspondence.sourceParameters)).toBeLessThan(2 * Math.PI);
    const positions = mesh.geometry.positions, indices = mesh.geometry.indices!;
    const edges = new Map<string, number>();
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map(j => Array.from(positions.slice(j * 3, j * 3 + 3)));
      const ab = b.map((v, j) => v - a[j]), ac = c.map((v, j) => v - a[j]);
      expect(Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0])).toBeGreaterThan(1e-8);
      for (const [u, v] of [[indices[i], indices[i + 1]], [indices[i + 1], indices[i + 2]], [indices[i + 2], indices[i]]]) {
        const key = [u, v].sort((x, y) => x - y).join(":"); edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every(count => count === 2)).toBe(true);
  });

  it("honors tube, ribbon, profile, cap, seam, twist, and frame settings", () => {
    const tube = createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "tube", longitudinalResolution: 8, radialResolution: 5, tubeRadius: 0.3, caps: false, boundaryPolicy: "open", framePolicy: "frenet", twist: Math.PI } });
    expect(tube.vertexCount).toBe(45);
    expect(tube.faceCount).toBe(80);
    expect(tube.identity.settings).toMatchObject({ radialResolution: 5, tubeRadius: 0.3, caps: false, framePolicy: "frenet", twist: Math.PI });
    const capped = createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "tube", longitudinalResolution: 8, radialResolution: 5, caps: true } });
    expect(capped.vertexCount).toBe(47);
    expect(capped.faceCount).toBe(90);
    const ribbon = createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "ribbon", longitudinalResolution: 8, ribbonWidth: 0.4, ribbonOrientation: "binormal", boundaryPolicy: "open" } });
    expect(ribbon.vertexCount).toBe(18);
    expect(ribbon.faceCount).toBe(16);
    const profile = createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "swept-profile", profile: [[-1, -1], [1, -1], [0, 1]], longitudinalResolution: 8, caps: false, boundaryPolicy: "open" } });
    expect(profile.faceCount).toBe(48);
  });

  it("maps selections in both directions and carries provenance into Mesh Analysis", () => {
    const record = createCurveMeshRecord(createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "tube", longitudinalResolution: 10, radialResolution: 4 } }), "Helix tube");
    const exactParameter = record.payload.correspondence.sourceParameters[12];
    const toMesh = mapCurveSelectionToMesh(record.payload.correspondence, [exactParameter]);
    expect(toMesh.state).toBe("complete");
    expect(mapMeshSelectionToCurve(record.payload.correspondence, toMesh.meshVertexIndices)).toMatchObject({ state: "complete" });
    const handoff = curveMeshToSurfaceMesh(record, "live");
    expect(handoff.source).toMatchObject({ kind: "derivedCurve", role: "live", sourceCurveId: "helix", sourceCurveRevision: 7, sourceFidelity: "parametric", variant: "tube", framePolicy: "bishop" });
    expect(handoff.indices?.length).toBe(record.payload.geometry.indices?.length);
  });

  it("replays both sides of a closed seam and rejects an edited mesh with the same counts", () => {
    const circle = { ...helix, domain: { ...helix.domain, closed: true },
      eval: (t: number) => ({ x: Math.cos(t), y: Math.sin(t), z: 0 }),
      derivative: (t: number) => ({ x: -Math.sin(t), y: Math.cos(t), z: 0 }),
    };
    const payload = createDerivedCurveMesh({ definition, curve: circle, settings: { longitudinalResolution: 8, radialResolution: 4 } });
    const snapshot = curveMeshToSurfaceMesh(createCurveMeshRecord(payload, "Circle tube"), "snapshot");
    const adapter = MeshDocumentAdapter.fromMesh(snapshot);
    const document = JSON.parse(JSON.stringify(adapter.document()));
    const reopened = MeshDocumentAdapter.restore({ document, resourceBytes: adapter.resources.bytes(document.source.resource)! }).mesh();
    const lookup = checkedCurveMeshStations(reopened, definition.domain)!;
    const face = payload.faceCount - 1;
    expect(lookup(face)).toEqual([
      { parameter: 0, fraction: 0 }, { parameter: 7 * Math.PI / 4, fraction: 7 / 8 },
    ]);
    expect(lookup(-1)).toEqual([]);
    const moved = reopened.positions.slice();
    moved[0] += .125;
    expect(checkedCurveMeshStations({ ...reopened, positions: moved }, definition.domain)).toBeNull();
    const reordered = reopened.indices!.slice();
    [reordered[1], reordered[2]] = [reordered[2], reordered[1]];
    expect(checkedCurveMeshStations({ ...reopened, indices: reordered }, definition.domain)).toBeNull();
  });

  it("tracks stale, regenerate, freeze, and detach transitions without losing history", () => {
    const settings = { ...DEFAULT_CURVE_MESH_SETTINGS, longitudinalResolution: 10 };
    const initial = createCurveMeshRecord(createDerivedCurveMesh({ definition, curve: helix, settings, now: 10 }), "Helix tube");
    const nextDefinition = { ...definition, identity: { ...definition.identity, curveRevision: 8 } };
    const stale = markCurveMeshStale(initial, nextDefinition, settings, 20);
    expect(stale.identity).toMatchObject({ state: "stale", staleReason: "Source changed from Curve revision 7 to 8." });
    const regenerated = regenerateCurveMeshRecord(stale, nextDefinition, helix, settings, 30);
    expect(regenerated.identity).toMatchObject({ state: "live-current", meshRevision: 2, sourceCurveRevision: 8 });
    expect(regenerated.history.map((entry) => entry.action)).toEqual(["created", "marked-stale", "regenerated"]);
    expect(freezeCurveMeshRecord(regenerated, 40).identity.state).toBe("frozen-snapshot");
    const detached = detachCurveMeshRecord(regenerated, 50);
    expect(detached.identity).toMatchObject({ state: "detached", meshRevision: 1 });
    expect(markCurveMeshStale(detached, definition, settings, 60)).toBe(detached);
  });

  it("extracts Mesh boundaries, selected/feature chains, cross-sections, and supplied polylines", () => {
    const boundary = extractMeshCurves({ mesh: quadMesh, kind: "boundary-loops" });
    expect(boundary).toHaveLength(1);
    expect(boundary[0].points).toHaveLength(5);
    expect(boundary[0].sourceVertexIndices).toHaveLength(5);
    expect(extractMeshCurves({ mesh: quadMesh, kind: "selected-edge-chain", selectedEdges: [[0, 1], [1, 2]] })[0].points).toHaveLength(3);
    expect(extractMeshCurves({ mesh: quadMesh, kind: "feature-edge-chains", featureEdges: [[2, 3]] })[0].kind).toBe("feature-edge-chains");
    expect(extractMeshCurves({ mesh: quadMesh, kind: "feature-edge-chains" })).toHaveLength(1);
    const sections = extractMeshCurves({ mesh: quadMesh, kind: "cross-section", crossSection: { normal: { x: 0, y: 0, z: 1 } } });
    expect(sections).toHaveLength(1);
    expect(sections[0].points.length).toBeGreaterThanOrEqual(2);
    expect(sections[0].sourceFaceIndices.length).toBeGreaterThan(0);
    const polyline = extractMeshCurves({ mesh: quadMesh, kind: "polylines", polylines: [[{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }]] });
    expect(polyline[0]).toMatchObject({ fidelity: "polyline-approximation", sourceVertexIndices: new Uint32Array() });
    const derivedPolyline = curveMeshToSurfaceMesh(createCurveMeshRecord(createDerivedCurveMesh({ definition, curve: helix, settings: { outputMode: "polyline", longitudinalResolution: 6 } }), "Derived polyline"), "live");
    expect(extractMeshCurves({ mesh: derivedPolyline, kind: "polylines" })[0].points).toHaveLength(7);
  });

  it("fits only on explicit request and reports tolerance and residuals", () => {
    const extracted = extractMeshCurves({ mesh: quadMesh, kind: "boundary-loops" })[0];
    const fit = fitExtractedMeshCurve(extracted, { tolerance: 1e-5, degree: 1 });
    expect(fit.definition.kind).toBe("b-spline");
    expect(fit.residuals).toHaveLength(extracted.points.length);
    expect(fit).toMatchObject({ tolerance: 1e-5, accepted: true, source: extracted });
    expect(fit.maximumResidual).toBeLessThanOrEqual(1e-5);
  });
});
