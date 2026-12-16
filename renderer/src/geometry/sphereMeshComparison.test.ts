import { describe, expect, it } from "vitest";
import { buildSurfaceMeshFromGeometry } from "../mesh/surfaceMesh";
import { GEOMETRY_OBJECT_REGISTRY } from "./proceduralObjects";
import { measureSphereDisplayMesh, sphereDisplayMeshErrors } from "./sphereMeshComparison";

function sampleSphere(radius: number, longitude: number, latitude: number) {
  const geometry = GEOMETRY_OBJECT_REGISTRY.sphere.build({ radius, widthSegments: longitude, heightSegments: latitude });
  try {
    return buildSurfaceMeshFromGeometry(geometry, "Display sphere", { kind: "proceduralObjects" }, { mergeVertices: false });
  } finally {
    geometry.dispose();
  }
}

describe("sphere display mesh measurements", () => {
  it("measures convergence from the triangles and validates their Euler characteristic", () => {
    const coarse = measureSphereDisplayMesh(sampleSphere(1, 8, 5));
    const fine = measureSphereDisplayMesh(sampleSphere(1, 64, 40));
    const coarseErrors = sphereDisplayMeshErrors(coarse, 1, 1);
    const fineErrors = sphereDisplayMeshErrors(fine, 1, 1);
    expect(coarse).toMatchObject({ closed: true, euler: 2 });
    expect(fine).toMatchObject({ closed: true, euler: 2 });
    expect(fineErrors.area!).toBeLessThan(coarseErrors.area!);
    expect(fineErrors.volume!).toBeLessThan(coarseErrors.volume!);
    expect(fineErrors.gaussian!).toBeLessThan(coarseErrors.gaussian!);
    expect(fineErrors.values.area).toBeLessThan(4 * Math.PI);
  });

  it("compares measurements in world units after uniform scaling", () => {
    const local = measureSphereDisplayMesh(sampleSphere(2, 32, 20));
    const base = sphereDisplayMeshErrors(local, 2, 1);
    const scaled = sphereDisplayMeshErrors(local, 6, 3);
    expect(scaled.values.area).toBeCloseTo(base.values.area * 9);
    expect(scaled.values.volume).toBeCloseTo(base.values.volume! * 27);
    expect(scaled.values.gaussian).toBeCloseTo(base.values.gaussian! / 9);
    expect(scaled.volume).toBeCloseTo(base.volume!);
  });

  it("withholds volume and curvature when the sphere's display mesh has a hole", () => {
    const mesh = sampleSphere(1, 8, 5);
    const open = measureSphereDisplayMesh({ ...mesh, indices: mesh.indices!.slice(3) });
    expect(open).toMatchObject({ closed: false, volume: null, medianGaussian: null, euler: 1 });
    expect(open.area).toBeGreaterThan(0);
  });
});
