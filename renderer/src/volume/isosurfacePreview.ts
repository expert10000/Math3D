import type { VolumeGrid } from "../scene/datasets";
import { sampleVolumeGridAtIndex } from "../scene/volume/volumeSampling";
/** Bound synchronous preview work. Explicit Apply still uses the full source grid. */
export const volumeIsosurfacePreviewGrid = (source: VolumeGrid, maximumDimension = 48): VolumeGrid => {
  if (source.dims.every(n => n <= maximumDimension)) return source;
  const dims = source.dims.map(n => Math.min(n, maximumDimension)) as VolumeGrid["dims"];
  const ratios = dims.map((n,axis) => n > 1 ? (source.dims[axis]-1)/(n-1) : 1);
  const count = dims[0]*dims[1]*dims[2];
  const scalars = source.scalars instanceof Float64Array ? new Float64Array(count) : new Float32Array(count);
  for (let z=0;z<dims[2];z++) for(let y=0;y<dims[1];y++) for(let x=0;x<dims[0];x++)
    scalars[x+dims[0]*(y+dims[1]*z)] = sampleVolumeGridAtIndex(source,[x*ratios[0],y*ratios[1],z*ratios[2]],"linear","clamp");
  return {...source,dims,scalars,spacing:ratios.map((ratio,axis) => ratio*(source.spacing?.[axis] ?? 1)) as [number,number,number]};
};
