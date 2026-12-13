import { describe, expect, it } from "vitest";
import { adaptSurfaceDefinition } from "./infrastructure";
import { compactDerivedSurfaceMesh, createDerivedSurfaceMeshPayload, transitionDerivedSurfaceMeshRecord } from "./derivedSurfaceMesh";
import {
  createMeasuredChartPatchMesh, createSurfaceMeshForHandoff, derivedSurfaceMeshIsIndependent,
  derivedSurfaceMeshMatchesRecord, evaluateMeasuredTorusPatchVertex, measuredTorusPatchVertexParameter,
} from "./surfaceMeshHandoff";
import { createMeshAnalysisMeshIdentity } from "../mesh/analysisResultStore";

const definition = adaptSurfaceDefinition({ id: "torus", revision: 3, label: "Torus", representation: "parametric", familyId: "torus", expressions: { x: "x", y: "y", z: "z" }, domain: { kind: "parameter", u: { min: 0, max: 6.28 }, v: { min: 0, max: 6.28 } } });
const payload = createDerivedSurfaceMeshPayload({ definition, label: "Torus live", vertexCount: 3, faceCount: 1, method: "parameter-grid", settings: { resolution: 32 }, backend: { id: "threejs-native" }, createdAt: 10, correspondence: { parameterCoordinates: [0, 0, 1, 0, 0, 1], sourceSampleIndices: [0, 1, 2] } });
const liveRecord = compactDerivedSurfaceMesh(payload, "Torus live");
const geometry = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };

describe("Surface to Mesh handoff", () => {
  it("uses the baked Float64 UV and the same Torus revision to evaluate a vertex", () => {
    const source = adaptSurfaceDefinition({
      id: "param:torus", revision: 3, label: "Torus", representation: "parametric", familyId: "torus",
      expressions: { x: "preset:torus:x", y: "preset:torus:y", z: "preset:torus:z" },
      domain: { kind: "parameter", u: { min: -Math.PI, max: Math.PI, periodic: true },
        v: { min: -Math.PI, max: Math.PI, periodic: true } },
      sampling: { uSegments: 30, vSegments: 30 },
    });
    const v = -Math.PI / 6;
    const patch = createMeasuredChartPatchMesh(source, {
      bounds: { horizontalMin: -Math.PI, horizontalMax: Math.PI, verticalMin: v, verticalMax: -v },
      resolution: 64, stitchedU: true, positions: Float32Array.from(geometry.positions),
      indices: Uint32Array.from(geometry.indices),
      parameterCoordinates: new Float64Array([-Math.PI, v, -3, v, -Math.PI, 0]),
    });
    const mesh = createSurfaceMeshForHandoff({ ...patch });
    expect(mesh.uvs?.[0]).toBe(Math.fround(-Math.PI));
    expect(mesh.uvs?.[0]).not.toBe(-Math.PI);
    const uv = measuredTorusPatchVertexParameter(source, patch.payload, 0)!;
    expect(uv).toEqual([-Math.PI, v]);
    const probe = evaluateMeasuredTorusPatchVertex(source, uv)!;
    expect(probe.differential.masks.valid).toBe(true);
    const position = probe.differential.jet!.position;
    expect(position[0]).toBeCloseTo(-1.8330127018922193, 10);
    expect(position[1]).toBeCloseTo(0, 10);
    expect(position[2]).toBeCloseTo(-0.25, 10);
    expect(Math.abs(probe.differential.gaussianCurvature! - 0.9449202429316944)).toBeLessThan(1e-4);
    for (const index of [null, -1, 0.5, 3]) {
      expect(measuredTorusPatchVertexParameter(source, patch.payload, index)).toBeNull();
    }
    const next = { ...source, identity: { ...source.identity, key: "different-revision", surfaceRevision: 4 } };
    expect(measuredTorusPatchVertexParameter(next, patch.payload, 0)).toBeNull();
    expect(measuredTorusPatchVertexParameter(source, payload, 0)).toBeNull();
  });

  it("creates a linked live mesh with complete source provenance and UVs", () => {
    const mesh = createSurfaceMeshForHandoff({ record: liveRecord, payload, geometry });
    expect(mesh.source).toMatchObject({ kind: "derivedSurface", role: "live", sourceSurfaceId: "torus", sourceSurfaceRevision: 3, meshRevision: 1, correspondenceId: payload.correspondenceId });
    expect(Array.from(mesh.uvs ?? [])).toEqual([0, 0, 1, 0, 0, 1]);
    expect(derivedSurfaceMeshMatchesRecord(mesh, liveRecord)).toBe(true);
    expect(derivedSurfaceMeshIsIndependent(mesh)).toBe(false);
    expect(createMeshAnalysisMeshIdentity(mesh).sourceLabel).toContain("surface:torus:r3");
  });

  it("materializes a frozen snapshot by cloning geometry arrays", () => {
    const snapshot = transitionDerivedSurfaceMeshRecord(liveRecord, "frozen-snapshot", 20);
    const snapshotPayload = { ...payload, meshId: snapshot.identity.meshId, identity: snapshot.identity, live: false };
    const mesh = createSurfaceMeshForHandoff({ record: snapshot, payload: snapshotPayload, geometry });
    (geometry.positions as number[])[0] = 99;
    expect(mesh.positions[0]).toBe(0);
    expect(mesh.source).toMatchObject({ kind: "derivedSurface", role: "snapshot", state: "frozen-snapshot" });
    expect(derivedSurfaceMeshIsIndependent(mesh)).toBe(true);
  });

  it("keeps the immutable source revision when a later Surface revision exists", () => {
    const snapshot = transitionDerivedSurfaceMeshRecord(liveRecord, "frozen-snapshot", 20);
    const mesh = createSurfaceMeshForHandoff({ record: snapshot, payload: { ...payload, meshId: snapshot.identity.meshId, identity: snapshot.identity, live: false }, geometry });
    expect(mesh.source.kind === "derivedSurface" && mesh.source.sourceSurfaceRevision).toBe(3);
    expect(definition.identity.surfaceRevision + 1).toBe(4);
  });
});
