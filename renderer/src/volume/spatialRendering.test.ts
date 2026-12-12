import { volumeIsosurfacePreviewGrid } from "./isosurfacePreview";
import { getSliceInfo, sampleGridTrilinear, sliceVolumeData, volumeSliceContours } from "../scene/volume/sliceVolume";
import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import type { VolumeGrid } from "../scene/datasets";
import { marchingCubesVolume } from "../math/marchingCubes";
import { volumeBoxToWorldMatrix, volumeGridIndexToWorld, orientVolumeMesh } from "./spatial";
import { adaptDenseGridVolume } from "./infrastructure";
import { createVolumeJobRequest, executeVolumeJobRequest, volumeJobCacheKey } from "./computation";
const grid: VolumeGrid = { dims:[2,2,2], origin:[10,20,30], spacing:[1,2,3],
  direction:[0,-1,0,1,0,0,0,0,1], scalars:new Float32Array([0,1,0,1,0,1,0,1]) };

describe("Volume spatial rendering and extraction", () => {
  it("places CPU and worker isosurfaces on the same world plane as slices", async () => {
    const surface = marchingCubesVolume(grid,.5)!;
    for(let i=0;i<surface.positions.length;i+=3) expect(surface.positions[i+1]).toBe(20.5);
    const volume = adaptDenseGridVolume({id:"rotated",label:"Rotated",sourceLabel:"test",dataset:{kind:"volume",grid},grid,tracker:new Map()});
    const request = createVolumeJobRequest({requestId:"rotate",operation:"marchingCubes",volume,grid,parameters:{isoValue:.5}});
    const result = await executeVolumeJobRequest(request);
    expect(result.output.positions).toEqual(surface.positions);
    expect(volumeJobCacheKey(request)).not.toBe(volumeJobCacheKey({...request,direction:undefined}));
  });

  it.each([
    { label: "ordinary scale", left: -1, right: 3, iso: 0, expectedX: 0.25 },
    { label: "tiny scale", left: -1e-200, right: 3e-200, iso: 0, expectedX: 0.25 },
    { label: "subnormal scale", left: Number.MIN_VALUE, right: 5 * Number.MIN_VALUE, iso: 2 * Number.MIN_VALUE, expectedX: 0.25 },
    { label: "overflowing span", left: -1e308, right: 1.5e308, iso: 0, expectedX: 0.4 },
    { label: "overflowing offset and span", left: -Number.MAX_VALUE, right: Number.MAX_VALUE, iso: 1e308,
      expectedX: 0.5 + 0.5 * (1e308 / Number.MAX_VALUE) },
    { label: "level at an endpoint", left: -Number.MAX_VALUE, right: Number.MAX_VALUE, iso: Number.MAX_VALUE, expectedX: 1 },
  ])("interpolates a Float64 plane at $label", ({ left, right, iso, expectedX }) => {
    const scalars = Float64Array.of(left, right, left, right, left, right, left, right);
    const mesh = marchingCubesVolume({ dims: [2, 2, 2], scalars }, iso)!;
    expect(mesh.indices).toHaveLength(6);
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    for (let index = 0; index < mesh.positions.length; index += 3) {
      expect(mesh.positions[index]).toBeCloseTo(expectedX, 6);
    }
  });

  it("preserves the tiny-value plane in the rotated preview and worker output", async () => {
    const left = -1e-200, right = 3e-200;
    const preciseGrid: VolumeGrid = { ...grid, scalars: Float64Array.of(left, right, left, right, left, right, left, right) };
    const preview = marchingCubesVolume(volumeIsosurfacePreviewGrid(preciseGrid), 0)!;
    expect(preview.indices).toHaveLength(6);
    for (let index = 0; index < preview.positions.length; index += 3) {
      expect(preview.positions[index + 1]).toBe(20.25);
    }
    const volume = adaptDenseGridVolume({
      id: "tiny-rotated", label: "Tiny rotated plane", sourceLabel: "test",
      dataset: { kind: "volume", grid: preciseGrid }, grid: preciseGrid, tracker: new Map(),
    });
    const request = createVolumeJobRequest({
      requestId: "tiny-rotated", operation: "marchingCubes", volume, grid: preciseGrid, parameters: { isoValue: 0 },
    });
    const result = await executeVolumeJobRequest(request);
    expect(result.output.positions).toEqual(preview.positions);
    expect(result.output.indices).toEqual(preview.indices);
  });

  it("maps both render-box conventions to the grid world transform", () => {
    for(const centered of [false,true]) {
      const matrix = new Matrix4().fromArray(volumeBoxToWorldMatrix(grid,centered));
      for(const x of [0,1]) for(const y of [0,1]) for(const z of [0,1]) {
        const shift = centered ? .5 : 0;
        const world = new Vector3(x-shift,y-shift,z-shift).applyMatrix4(matrix).toArray();
        expect(world).toEqual(volumeGridIndexToWorld(grid,[x,y,z]));
      }
    }
  });
  it("orients backend normals and preserves winding through reflection", () => {
    const mesh = orientVolumeMesh({positions:new Float32Array([0,0,0,1,0,0,0,1,0]),
      normals:new Float32Array([0,0,1,0,0,1,0,0,1]),indices:new Uint32Array([0,1,2])},
      {direction:[-1,0,0,0,1,0,0,0,1]});
    expect(Array.from(mesh.indices)).toEqual([0,2,1]);
    expect(Array.from(mesh.positions.slice(3,6))).toEqual([-1,0,0]);
    expect(Array.from(mesh.normals.slice(0,3))).toEqual([0,0,1]);
  });
  it("does not emit NaN triangles through missing source samples", () => {
    expect(marchingCubesVolume({...grid,scalars:new Float32Array([NaN,1,0,1,0,1,0,1])},.5)).toBeNull();
  });

  it("places descending slice contours and probes at the matching world coordinates", () => {
    const source: VolumeGrid = {
      dims: [4, 3, 2], origin: [10, 20, 30], spacing: [-2, 3, 1],
      scalars: Float64Array.from({ length: 24 }, (_, index) => index % 4),
    };
    const slice = sliceVolumeData(source, "z", 0);
    expect(slice.plane).toMatchObject({ center: [7, 23, 30], width: 6, height: 6 });
    expect(Array.from(slice.values.slice(0, 4))).toEqual([0, 1, 2, 3]);
    const points = volumeSliceContours(slice, [0.5]).flat();
    expect(points).toHaveLength(3);
    expect(points.map(point => point.x)).toEqual([9, 9, 9]);
    expect(points.map(point => point.y).sort((a, b) => a - b)).toEqual([20, 23, 26]);
    const { center, u, width } = slice.plane;
    for (const [side, expected] of [[-1, 0], [1, 3]]) {
      const location = new Vector3(...center).addScaledVector(new Vector3(...u), side * width / 2);
      expect(location.x).toBe(side < 0 ? 10 : 4);
      expect(sampleGridTrilinear(source, location.toArray())).toBe(expected);
    }
  });

  it.each([
    { axis: "x", fixed: 0, horizontal: 1, vertical: 2 },
    { axis: "y", fixed: 1, horizontal: 0, vertical: 2 },
    { axis: "z", fixed: 2, horizontal: 0, vertical: 1 },
  ] as const)("maps $axis slice corners through rotated grids with ascending or descending spacing", ({ axis, fixed, horizontal, vertical }) => {
    const spacings: [number, number, number][] = [[2, 3, 4], [-2, 3, -4]];
    for (const spacing of spacings) {
      const source: VolumeGrid = { ...grid, dims: [4, 3, 2], spacing };
      const { plane } = getSliceInfo(source, axis, 1);
      for (const i of [0, source.dims[horizontal] - 1]) {
        for (const j of [0, source.dims[vertical] - 1]) {
          const index: [number, number, number] = [0, 0, 0];
          index[fixed] = 1;
          index[horizontal] = i;
          index[vertical] = j;
          const corner = new Vector3(...plane.center)
            .addScaledVector(new Vector3(...plane.u), i === 0 ? -plane.width / 2 : plane.width / 2)
            .addScaledVector(new Vector3(...plane.v), j === 0 ? -plane.height / 2 : plane.height / 2);
          expect(corner.toArray()).toEqual(volumeGridIndexToWorld(source, index));
        }
      }
    }
  });
});


it("keeps bounded Float64 previews aligned to source samples and bounds", () => {
  const source: VolumeGrid = {...grid,dims:[80,2,2],scalars:Float64Array.from({length:320},(_,i) => 16777217 + i%80)};
  const preview = volumeIsosurfacePreviewGrid(source);
  expect(preview.dims).toEqual([48,2,2]); expect(preview.scalars).toBeInstanceOf(Float64Array);
  expect(preview.scalars[0]).toBe(16777217);
  expect(volumeGridIndexToWorld(preview,[47,1,1])).toEqual(volumeGridIndexToWorld(source,[79,1,1]));
  expect(sampleGridTrilinear(preview,volumeGridIndexToWorld(preview,[47,1,1]))).toBe(16777296);
  const precise = {...grid,scalars:new Float64Array([16777217,16777218,16777217,16777218,16777217,16777218,16777217,16777218])};
  const mesh = marchingCubesVolume(precise,16777217.5)!;
  for(let i=0;i<mesh.positions.length;i+=3) expect(mesh.positions[i+1]).toBe(20.5);
});
