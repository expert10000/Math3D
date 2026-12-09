import { volumeIsosurfacePreviewGrid } from "./isosurfacePreview";
import { sampleGridTrilinear } from "../scene/volume/sliceVolume";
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
