import { expect, test } from "vitest";
import { createCurveMeshFaceStationLookup, runLanguageCommand } from "@math3d/core";

const indices = [0, 2, 4, 0, 4, 3];
const stations = [{ parameter: 0, fraction: 0 }, { parameter: .75, fraction: .75 }];

test("the native Mesh face command reports each supplied Curve station, including on a seam", () => {
  expect(createCurveMeshFaceStationLookup(indices, 5, [[0, 0], [2, .75], [4, 0]], { min: 0, max: 1 })(0)).toEqual(stations);
  expect(runLanguageCommand("M3DMeshFaceStations[{0,2,4,0,4,3},5,{{0,0},{2,3/4},{4,0}},0,{0,1}]")).toMatchObject({
    kind: "Scientific", data: { method: "indexed-curve-mesh-face-stations/v1", face: 0, stations },
  });
});

test("the native station lookup rejects unordered runs, invalid faces and invalid vertex indices", () => {
  const domain = { min: 0, max: 1 };
  expect(() => createCurveMeshFaceStationLookup(indices, 5, [[0, 0], [4, .75], [2, 0]], domain)).toThrow(/ordered station runs/);
  expect(() => createCurveMeshFaceStationLookup(indices, 5, [[0, 0]], domain)(2)).toThrow(/zero-based face/);
  expect(() => createCurveMeshFaceStationLookup([0, 2, -1], 5, [[0, 0]], domain)(0)).toThrow(/invalid vertex index/);
});
