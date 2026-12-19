import { describe, expect, it } from "vitest";
import { evaluateGeometryMeshReadiness } from "./meshReadiness";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import {BoxGeometry} from "three";
import {computeGeometryAnalysisTopologySummary} from "./analysisBridge";
import { joinCoincidentGeometryMeshVertices } from "./meshPositionIdentity";

const mesh = (positions: number[], indices: number[] | null, normals?: number[] | null): SurfaceMeshData => ({
  label: "test",
  positions: new Float32Array(positions),
  indices: indices ? new Uint32Array(indices) : null,
  normals: normals ? new Float32Array(normals) : null,
  source: { kind: "detachedMesh" },
});

describe("evaluateGeometryMeshReadiness", () => {
  it("recognizes a closed hard-normal box without changing its display seams",()=>{
    const box=new BoxGeometry(1,1,1),positions=Float32Array.from(box.getAttribute("position").array),before=positions.slice();
    const input={positions,indices:Uint32Array.from(box.index!.array)};
    const report=evaluateGeometryMeshReadiness(input),topology=computeGeometryAnalysisTopologySummary(input);
    expect(report.stats).toMatchObject({boundaryEdgeCount:0,nonManifoldEdgeCount:0,suspectedSelfIntersectionPairs:0});
    expect(report.notes.join(" ")).not.toMatch(/open boundary|self-intersection detected/);
    expect(topology).toMatchObject({vertexCount:24,boundaryEdgeCount:24,eulerCharacteristic:6,
      geometric:{vertexCount:8,boundaryEdgeCount:0,boundaryCount:0,eulerCharacteristic:2}});
    expect(positions).toEqual(before);
  });
  it("does not close a real gap between nearby seam positions",()=>{
    const box=new BoxGeometry(1,1,1),positions=Float32Array.from(box.getAttribute("position").array);
    for(let i=0;i<4;i++)positions[i*3]+=1e-6;
    const report=evaluateGeometryMeshReadiness({positions,indices:Uint32Array.from(box.index!.array)});
    expect(report.stats.boundaryEdgeCount).toBeGreaterThan(0);
  });
  it("joins exact box seams for a Boolean operand and preserves real gaps", () => {
    const box = new BoxGeometry(1, 1, 1);
    const positions = Float32Array.from(box.getAttribute("position").array);
    const indices = Uint32Array.from(box.index!.array);
    const input: SurfaceMeshData = { label: "Box", source: { kind: "proceduralObjects" }, positions, indices };
    const closed = joinCoincidentGeometryMeshVertices(input);
    expect(computeGeometryAnalysisTopologySummary(closed)).toMatchObject({ vertexCount: 8, boundaryEdgeCount: 0 });
    expect(closed.indices).toHaveLength(indices.length);
    expect(input.positions).toHaveLength(24 * 3);

    const gapped = { ...input, positions: positions.slice() };
    for (let index = 0; index < 4; index++) gapped.positions[index * 3] += 1e-6;
    expect(computeGeometryAnalysisTopologySummary(joinCoincidentGeometryMeshVertices(gapped)).boundaryEdgeCount).toBeGreaterThan(0);
    box.dispose();
  });
  it("qualifies overlapping bounding boxes as inconclusive instead of reporting intersecting triangles",()=>{
    const report=evaluateGeometryMeshReadiness(mesh([0,0,0,2,0,0,0,2,0,2,2,0,2,1.1,0,1.1,2,0],[0,1,2,3,4,5]));
    expect(report.stats.suspectedSelfIntersectionPairs).toBeGreaterThan(0);
    expect(report.checks.find(check=>check.id==="self_intersection_warning")).toMatchObject({status:"unknown",detail:expect.stringContaining("have not been verified")});
    expect(report.notes.join(" ")).not.toContain("self-intersection detected");
  });
  it("retains genuine crossing candidates without claiming a certified intersection result",()=>{
    const report=evaluateGeometryMeshReadiness(mesh([-1,-1,0,1,-1,0,0,1,0,0,-.5,-1,0,-.5,1,0,.5,0],[0,1,2,3,4,5]));
    expect(report.stats.suspectedSelfIntersectionPairs).toBeGreaterThan(0);
    expect(report.checks.find(check=>check.id==="self_intersection_warning")?.status).toBe("unknown");
  });
  it("reports healthy mesh for a closed tetrahedron", () => {
    const tetra = mesh(
      [
        0, 0, 0,
        1, 0, 0,
        0, 1, 0,
        0, 0, 1,
      ],
      [
        0, 2, 1,
        0, 1, 3,
        0, 3, 2,
        1, 2, 3,
      ]
    );
    const report = evaluateGeometryMeshReadiness(tetra);
    expect(report.canSafelyBecomeMeshObject).toBe(true);
    expect(report.stats.nonManifoldEdgeCount).toBe(0);
    expect(report.stats.boundaryEdgeCount).toBe(0);
  });

  it("flags open boundary and non-manifold edge issues", () => {
    const openNonManifold = mesh(
      [
        0, 0, 0,
        1, 0, 0,
        0, 1, 0,
        0, -1, 0,
        0, 0, 1,
      ],
      [
        0, 1, 2,
        0, 1, 3,
        0, 1, 4,
      ]
    );
    const report = evaluateGeometryMeshReadiness(openNonManifold);
    expect(report.canSafelyBecomeMeshObject).toBe(false);
    expect(report.stats.nonManifoldEdgeCount).toBeGreaterThan(0);
    expect(report.stats.boundaryEdgeCount).toBeGreaterThan(0);
  });

  it("detects duplicate vertices and degenerate triangles", () => {
    const bad = mesh(
      [
        0, 0, 0,
        1, 0, 0,
        1, 0, 0,
        0, 0, 0,
      ],
      [
        0, 1, 2,
        1, 2, 3,
      ],
      [
        0, 0, 1,
      ]
    );
    const report = evaluateGeometryMeshReadiness(bad);
    expect(report.stats.duplicateVertexCount).toBeGreaterThan(0);
    expect(report.stats.degenerateTriangleCount).toBeGreaterThan(0);
    expect(report.checks.find((entry) => entry.id === "normals_valid")?.status).toBe("warning");
  });
});
