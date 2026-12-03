import { describe, expect, it } from "vitest";
import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from "three";
import { projectSurfaceSampleValues } from "./projectSurfaceSamples";
import type { SurfaceSample } from "./surfaceSampling";

describe("sampled Surface coloring", () => {
  it("projects sparse samples to the same rendered mesh in world space", () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, .8, 0, 0, 2, 0, 0, 4, 0, 0], 3));
    const mesh = new Mesh(geometry);
    mesh.position.x = 10;
    geometry.setDrawRange(0, 3);
    const samples: SurfaceSample[] = [
      { id: 0, vertexIndex: 0, meshKey: mesh.uuid, position: new Vector3(10, 0, 0), normal: new Vector3() },
      { id: 1, vertexIndex: 2, meshKey: mesh.uuid, position: new Vector3(12, 0, 0), normal: new Vector3() },
      { id: 2, meshKey: "other-mesh", position: new Vector3(10.8, 0, 0), normal: new Vector3() },
    ];
    const field = projectSurfaceSampleValues(mesh, samples, [2, 8, 999])!;
    expect(field[0]).toBe(2);
    expect(field[1]).toBe(2);
    expect(field[2]).toBe(8);
    expect(field[3]).toBeNaN();
    expect(projectSurfaceSampleValues(mesh, [samples[2]], [999])).toBeNull();
    geometry.dispose();
  });
});
