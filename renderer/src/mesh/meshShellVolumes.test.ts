import { describe, expect, it } from "vitest";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { meshReportGeometry } from "./meshReportBundle";
import { measureMeshShellVolumes } from "./meshShellVolumes";

const tetrahedron = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
const outwardFaces = [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3];
const inwardFaces = [4, 5, 6, 4, 7, 5, 5, 7, 6, 6, 7, 4];
const separatedPositions = Float32Array.from([...tetrahedron,
  ...tetrahedron.map((value, i) => value + (i % 3 === 0 ? 1_000_000 : 0))]);
const audit = (positions: Float32Array, faces: number[]) => {
  const indices = Uint32Array.from(faces);
  return measureMeshShellVolumes(positions, indices, computeMeshFaceComponents(indices, positions.length / 3));
};
const geometry = (faces: number[], preview = false) => Object.fromEntries(
  meshReportGeometry({ positions: separatedPositions, indices: Uint32Array.from(faces) }, preview).geometry
    .map(row => [row.quantity, row.value]),
);

describe("signed shell volume", () => {
  it("measures opposite contributions in separate shells, including a distant translated shell", () => {
    const faces = [...outwardFaces, ...inwardFaces];
    expect(audit(separatedPositions, faces)).toEqual([
      { signedVolume: 1 / 6, reason: null },
      { signedVolume: -1 / 6, reason: null },
    ]);
    expect(geometry(faces)).toMatchObject({
      "Net signed shell contribution": 0,
      "Qualified shell volumes": "2 of 2",
      "Winding cancellation": "Opposite signed shell contributions can cancel.",
    });
    expect(geometry(faces)).not.toHaveProperty("Absolute signed-volume estimate");
  });

  it("preserves the valid shell when a neighbor is open or inconsistently wound", () => {
    const open = [...outwardFaces, ...inwardFaces.slice(0, -3)];
    expect(audit(separatedPositions, open)).toEqual([
      { signedVolume: 1 / 6, reason: null },
      { signedVolume: null, reason: "open", inconsistentInteriorEdges: 0 },
    ]);
    expect(geometry(open)).toMatchObject({
      "Net signed shell contribution": null,
      "Qualified shell volumes": "1 of 2",
    });
    expect(audit(separatedPositions, [...outwardFaces, 4, 6, 5, ...inwardFaces.slice(3)])[1])
      .toEqual({ signedVolume: null, reason: "inconsistent-winding" });
  });

  it("measures two edge-connected shells independently when they touch at just one indexed vertex", () => {
    const positions = Float32Array.from([...tetrahedron, -1, 0, 0, 0, -1, 0, 0, 0, -1]);
    const indices = Uint32Array.from([...outwardFaces, ...outwardFaces.map(vertex => vertex === 0 ? 0 : vertex + 3)]);
    const { geometry, topology } = meshReportGeometry({ positions, indices });
    expect(topology).toEqual(expect.arrayContaining([
      { quantity: "Vertex-connected components", value: 1, unit: "count" },
      { quantity: "Edge-connected shells", value: 2, unit: "count" },
    ]));
    expect(geometry.find(row => row.quantity === "Net signed shell contribution")?.value).toBe(0);
  });

  it("withholds degenerate or nonmanifold components and fast-preview volume", () => {
    expect(audit(separatedPositions, [...outwardFaces, 0, 2, 1])).toEqual([
      { signedVolume: null, reason: "non-manifold" },
    ]);
    const degenerate = Float32Array.from([0, 0, 0, 1, 0, 0, 2, 0, 0]);
    expect(audit(degenerate, [0, 1, 2])).toEqual([{ signedVolume: null, reason: "invalid-triangle" }]);
    expect(geometry(outwardFaces)["Absolute signed-volume estimate"]).toBe(1 / 6);
    expect(geometry(outwardFaces, true)["Absolute signed-volume estimate"]).toBeNull();
  });
});
