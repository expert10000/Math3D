import { describe, expect, it } from "vitest";
import { evaluateGeometryMeshReadiness } from "../geometry/meshReadiness";
import { computeMeshTopologyInspector } from "./topologyInspector";
import {
  createLocalMeshHealthResult,
  deriveMeshHealthState,
  getBooleanValidationBlockers,
  getMeshHealthBlockers,
  mergeCgalMeshHealthResult,
  type MeshHealthResult,
  type MeshHealthValidation,
} from "./meshHealth";

const makeHealth = (overrides: Partial<MeshHealthResult> = {}): MeshHealthResult => ({
  state: "Healthy",
  backend: "math3d",
  cleanMesh: true,
  trianglesValid: true,
  vertexCount: 4,
  faceCount: 4,
  edgeCount: 6,
  componentCount: 1,
  invalidVertexCount: 0,
  invalidFaceCount: 0,
  degenerateTriangleCount: 0,
  boundaryEdgeCount: 0,
  boundaryLoopCount: 0,
  nonManifoldEdgeCount: 0,
  duplicateVertexCount: 0,
  duplicateVertexGroups: [],
  duplicateFaceCount: 0,
  eulerCharacteristic: 2,
  manifold: true,
  watertight: true,
  orientable: true,
  orientationConsistent: true,
  selfIntersection: { checked: true, suspectedPairs: 0, sampledFaces: 4, truncated: false, complete: true },
  selfIntersectionPairs: 0,
  weldTolerance: 1e-4,
  diagnostics: [],
  warnings: [],
  sphereSeamWarning: false,
  ...overrides,
});

const makeValidation = (overrides: Partial<MeshHealthValidation> = {}): MeshHealthValidation => ({
  vertexCount: 4,
  faceCount: 4,
  edgeCount: 6,
  componentCount: 1,
  boundaryEdgeCount: 0,
  nonManifoldEdgeCount: 0,
  invalidFaceCount: 0,
  degenerateFaceCount: 0,
  duplicateFaceCount: 0,
  watertight: true,
  manifold: true,
  oriented: true,
  selfIntersection: { checked: true, suspectedPairs: 0, sampledFaces: 4, truncated: false, complete: true },
  diagnostics: ["CGAL validation complete"],
  warnings: [],
  ...overrides,
});

describe("canonical mesh health", () => {
  it("keeps bounding-box overlaps separate from tested pairs on a closed indexed tetrahedron", () => {
    const mesh = {
      label: "Tetrahedron",
      source: { kind: "detachedMesh" as const, fromLabel: "reference" },
      positions: new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,1]),
      indices: new Uint32Array([0,2,1, 0,1,3, 1,2,3, 2,0,3]),
    };
    const readiness = evaluateGeometryMeshReadiness(mesh);
    const local = createLocalMeshHealthResult(readiness, computeMeshTopologyInspector(mesh));
    expect(local).toMatchObject({ eulerCharacteristic: 2, watertight: true, state: "Unverified" });
    expect(mergeCgalMeshHealthResult(local, makeValidation()).state).toBe("Healthy");
    const overlaps = createLocalMeshHealthResult({
      ...readiness, stats: { ...readiness.stats, suspectedSelfIntersectionPairs: 3 },
    }, computeMeshTopologyInspector(mesh));
    expect(overlaps).toMatchObject({ state: "Unverified", selfIntersectionPairs: 0, selfIntersection: { candidatePairs: 3 } });
  });

  it("separates the operation preflight from a positive solid verdict", () => {
    const sample = makeValidation();
    sample.selfIntersection.complete = false;
    expect(getBooleanValidationBlockers(sample)).toEqual([]);
    expect(getMeshHealthBlockers(mergeCgalMeshHealthResult(makeHealth(), sample))).not.toEqual([]);
    expect(getBooleanValidationBlockers(makeValidation({ oriented: false }))).toContain("inconsistent orientation");
    expect(getBooleanValidationBlockers(makeValidation({ duplicateFaceCount: 1 }))).toContain("1 duplicate faces");
    sample.selfIntersection.checked = false;
    expect(getBooleanValidationBlockers(sample)).toContain("self-intersections not checked");
  });

  it("requires affirmative coverage of every face for a positive result", () => {
    const validation = makeValidation();
    const verified = mergeCgalMeshHealthResult(makeHealth(), validation);
    expect(verified.state).toBe("Healthy");
    expect(getMeshHealthBlockers(verified)).toEqual([]);
    for (const change of [{ complete: undefined }, { checked: false }, { truncated: true }, { sampledFaces: 3 }]) {
      const health = mergeCgalMeshHealthResult(makeHealth(), {
        ...validation,
        selfIntersection: { ...validation.selfIntersection, ...change },
      });
      expect(health.state).toBe("Unverified");
      expect(health.cleanMesh).toBe(true);
      expect(getMeshHealthBlockers(health)).toContain("full self-intersection check required");
    }
  });

  it("keeps structural, missing topology and duplicate evidence in the solid blockers", () => {
    for (const change of [{ manifold: null }, { watertight: null }, { orientationConsistent: null },
      { orientable: false }, { trianglesValid: false }, { invalidVertexCount: 1 },
      { duplicateVertexCount: 1 }, { faceCount: 0 }]) {
      const health = makeHealth(change);
      expect(deriveMeshHealthState(health)).not.toBe("Healthy");
      expect(getMeshHealthBlockers(health).length).toBeGreaterThan(0);
    }
  });

  it("requires a complete self-intersection check before declaring a clean mesh healthy", () => {
    const partial = { ...makeValidation(), selfIntersection: { ...makeValidation().selfIntersection,
      complete: false, method: "numpy-sampled-segment-triangle" } };
    const merged = mergeCgalMeshHealthResult(makeHealth(), partial);
    expect(merged.state).toBe("Unverified");
    expect(merged.selfIntersection.complete).toBe(false);
    expect(getMeshHealthBlockers(merged)).toContain("full self-intersection check required");
    expect(deriveMeshHealthState(makeHealth())).toBe("Healthy");
    expect(
      deriveMeshHealthState(
        makeHealth({ selfIntersection: { checked: false, suspectedPairs: 0, sampledFaces: 4, truncated: false } })
      )
    ).toBe("Unverified");
    expect(
      deriveMeshHealthState(
        makeHealth({ selfIntersection: { checked: true, suspectedPairs: 0, sampledFaces: 4, truncated: true } })
      )
    ).toBe("Unverified");
  });

  it("classifies structural defects and non-orientable topology as invalid", () => {
    expect(deriveMeshHealthState(makeHealth({ boundaryEdgeCount: 1, watertight: false }))).toBe("Invalid");
    expect(deriveMeshHealthState(makeHealth({ nonManifoldEdgeCount: 1, manifold: false }))).toBe("Invalid");
    expect(deriveMeshHealthState(makeHealth({ orientable: false }))).toBe("Invalid");
  });

  it("classifies repairable orientation, duplicate, and intersection findings as warnings", () => {
    expect(deriveMeshHealthState(makeHealth({ orientationConsistent: false }))).toBe("Warning");
    expect(deriveMeshHealthState(makeHealth({ duplicateFaceCount: 1 }))).toBe("Warning");
    expect(
      deriveMeshHealthState(
        makeHealth({ selfIntersection: { checked: true, suspectedPairs: 2, sampledFaces: 4, truncated: false } })
      )
    ).toBe("Warning");
  });

  it("merges CGAL validation as the authoritative integrity result", () => {
    const local = makeHealth({
      state: "Unverified",
      cleanMesh: false,
      selfIntersection: { checked: false, suspectedPairs: 0, sampledFaces: 4, truncated: false },
    });
    const result = mergeCgalMeshHealthResult(local, makeValidation({ duplicateFaceCount: 2, oriented: false }));

    expect(result.backend).toBe("hybrid");
    expect(result.duplicateFaceCount).toBe(2);
    expect(result.orientationConsistent).toBe(false);
    expect(result.state).toBe("Warning");
    expect(result.cleanMesh).toBe(false);
    expect(result.diagnostics).toEqual(["CGAL validation complete"]);
  });

  it("reports blockers from the same canonical result shown in the Inspector", () => {
    const blockers = getMeshHealthBlockers(
      makeHealth({
        state: "Invalid",
        cleanMesh: false,
        boundaryEdgeCount: 3,
        watertight: false,
        orientationConsistent: false,
        selfIntersection: { checked: false, suspectedPairs: 0, sampledFaces: 4, truncated: false },
      })
    );
    expect(blockers).toContain("not watertight");
    expect(blockers).toContain("3 boundary edges");
    expect(blockers).toContain("inconsistent orientation");
    expect(blockers).toContain("full self-intersection check required");
  });
});
