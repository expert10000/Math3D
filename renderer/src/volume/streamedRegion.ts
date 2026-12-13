import type { VolumeDataset } from "../scene/datasets";
import type {
  VolumeStreamApi, VolumeStreamMatchBounds, VolumeStreamRequest, VolumeStreamRegion, VolumeStreamResponse,
  VolumeStreamMetadata, VolumeStreamSource, VolumeStreamThresholdRegion, VolumeStreamTileRanking, VolumeStreamTriple,
} from "../../../src/shared/volumeStreaming";
import { volumeGridCellMeasures } from "./spatial";

export const STREAMED_REGION_EDGE = 128;
const axes = [0, 1, 2] as const;

export function streamedThresholdRegionMeasures(
  metadata: VolumeStreamMetadata, region: VolumeStreamThresholdRegion, aboveCount: number,
) {
  const { known, missing, exterior } = region.faceCounts;
  const groups = [known, missing, exterior];
  if (metadata.centering !== "cell" || !Number.isSafeInteger(aboveCount) || aboveCount < 0 ||
      !groups.every(group => Array.isArray(group) && group.length === 3 &&
        group.every(count => Number.isSafeInteger(count) && count >= 0)) ||
      !axes.every(axis => known[axis] + missing[axis] + exterior[axis] <= 2 * aboveCount)) return null;

  const { voxelVolume, faceAreas } = volumeGridCellMeasures(metadata);
  if (![voxelVolume, ...faceAreas].every(value => Number.isFinite(value) && value > 0)) return null;
  const area = (counts: VolumeStreamTriple) => axes.reduce<number>((sum, axis) => sum + counts[axis] * faceAreas[axis], 0);
  const knownArea = area(known), missingArea = area(missing), exteriorArea = area(exterior);
  const physicalVolume = aboveCount * voxelVolume, totalArea = knownArea + missingArea + exteriorArea;
  if (![physicalVolume, totalArea].every(Number.isFinite)) return null;
  return { physicalVolume, knownArea, missingArea, exteriorArea, totalArea };
}

export function validStreamTileRanking(source: VolumeStreamSource, result: VolumeStreamTileRanking, aboveCount: number) {
  const { edge, tileCount, maxTiles, maxResults } = source.tileRanking;
  const { dimensions } = source.metadata;
  const { matchingTileCount, counterBytes, tiles } = result;
  if (tileCount > maxTiles || counterBytes !== tileCount * Uint32Array.BYTES_PER_ELEMENT ||
      !Number.isSafeInteger(matchingTileCount) || matchingTileCount < 0 || matchingTileCount > tileCount ||
      !Array.isArray(tiles) || tiles.length !== Math.min(matchingTileCount, maxResults)) return false;

  const seen = new Set<number>();
  const [tileNx, tileNy] = dimensions.map(length => Math.ceil(length / edge));
  let total = 0, lastCount = Infinity, lastIndex = -1;
  for (const tile of tiles) {
    if (!tile || typeof tile !== "object") return false;
    const { origin, size, aboveCount: count } = tile;
    if (!Array.isArray(origin) || origin.length !== 3 || !Array.isArray(size) || size.length !== 3 ||
        !axes.every(axis => Number.isSafeInteger(origin[axis]) && origin[axis] >= 0 &&
          origin[axis] < dimensions[axis] && origin[axis] % edge === 0 &&
          size[axis] === Math.min(edge, dimensions[axis] - origin[axis])) ||
        !Number.isSafeInteger(count) || count < 1 || count > size[0] * size[1] * size[2]) return false;
    const index = origin[0] / edge + tileNx * (origin[1] / edge + tileNy * origin[2] / edge);
    if (seen.has(index) || count > lastCount || (count === lastCount && index <= lastIndex)) return false;
    seen.add(index);
    total += count;
    lastCount = count;
    lastIndex = index;
  }
  const omitted = matchingTileCount - tiles.length;
  return omitted ? total + omitted <= aboveCount && aboveCount <= total + omitted * lastCount : total === aboveCount;
}

/** Fit a padded match box, or keep the first real hit inside a bounded view. */
export function streamedMatchRegion(dimensions: VolumeStreamTriple, { min, max, first }: VolumeStreamMatchBounds) {
  if (![min, max, first].every(point => Array.isArray(point) && point.length === 3 && point.every(Number.isSafeInteger)) ||
      !axes.every(axis => min[axis] >= 0 && min[axis] <= first[axis] && first[axis] <= max[axis] && max[axis] < dimensions[axis]))
    return null;

  const extent = axes.map(axis => max[axis] - min[axis] + 1);
  const partial = extent.some(length => length > STREAMED_REGION_EDGE);
  const size = axes.map(axis => Math.min(dimensions[axis], STREAMED_REGION_EDGE, partial ? 64 : extent[axis] + 4)) as VolumeStreamTriple;
  const origin = axes.map(axis => {
    const start = partial
      ? first[axis] - Math.floor(size[axis] / 2)
      : min[axis] - Math.floor((size[axis] - extent[axis]) / 2);
    return Math.max(0, Math.min(start, dimensions[axis] - size[axis]));
  }) as VolumeStreamTriple;
  return { origin, size, partial };
}

/** A resident region, never a dense stand-in for the full file. */
export function streamedRegionDataset(source:VolumeStreamSource,region:VolumeStreamRegion):VolumeDataset {
  const m=source.metadata;
  if(!(region.values instanceof Float32Array||region.values instanceof Float64Array)||region.sourceId!==source.id||region.values.length!==region.size.reduce((p,n)=>p*n,1)||
      !Number.isSafeInteger(region.component)||region.component<0||region.component>=m.components||
      !region.size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=STREAMED_REGION_EDGE&&Number.isSafeInteger(region.origin[i])&&region.origin[i]>=0&&region.origin[i]+n<=m.dimensions[i]))
    throw new Error("Streamed Volume region does not match the selected source.");
  const origin=m.origin.map((value,world)=>value+[0,1,2].reduce((sum,axis)=>sum+m.direction[world*3+axis]*m.spacing[axis]*region.origin[axis],0)) as [number,number,number];
  const low=m.centering==="cell"?-.5:0;
  for(let corner=0;corner<8;corner++)for(let world=0;world<3;world++) {
    const coordinate=origin[world]+[0,1,2].reduce((sum,axis)=>sum+m.direction[world*3+axis]*m.spacing[axis]*
      ((corner&(1<<axis))?region.size[axis]-1-low:low),0);
    if(!Number.isFinite(coordinate))throw new Error("Streamed Volume region has unrepresentable physical coordinates.");
  }
  const extent=region.origin.map((start,axis)=>`${"XYZ"[axis]} ${start}–${start+region.size[axis]-1}`).join(", ");
  return {kind:"volume",grid:{dims:[...region.size],origin,spacing:[...m.spacing],direction:[...m.direction],centering:m.centering,scalars:region.values},
    label:`${source.fileName} · ${extent} · component ${region.component+1} of ${m.components}`,
    note:"File-backed region: analysis and export cover the loaded region only.",sourceId:`dense:stream:${source.versionToken}`,sourceRepresentation:"dense-scalar-grid",
    spatialUnits:{positionUnits:m.positionUnits,valueUnits:m.valueUnits,coordinateSystem:m.coordinateSystem},
    streamed:{source,origin:[...region.origin],size:[...region.size],component:region.component,bytesRead:region.bytesRead,maxReadBytes:region.maxReadBytes}};
}

/** Serialize native reads and withhold superseded replies, including late success after cancellation. */
export class VolumeRegionLoader {
  private readonly api:Pick<VolumeStreamApi,"read"|"cancel">;
  private generation=0;
  private active:VolumeStreamRequest|null=null;
  private tail:Promise<unknown>=Promise.resolve();
  private disposed=false;
  constructor(api:Pick<VolumeStreamApi,"read"|"cancel">){this.api=api;}
  cancel(){this.generation++;if(this.active)try{void this.api.cancel(this.active.sourceId,this.active.requestId).catch(()=>{});}catch{/* Window already closed. */}}
  dispose(){this.disposed=true;this.cancel();}
  load(request:VolumeStreamRequest):Promise<VolumeStreamResponse<VolumeStreamRegion>> {
    this.cancel();const generation=this.generation;
    const aborted=():VolumeStreamResponse<never>=>({ok:false,cancelled:true,error:"Volume region load cancelled or superseded."});
    const promise=this.tail.catch(()=>{}).then(async():Promise<VolumeStreamResponse<VolumeStreamRegion>>=>{
      if(this.disposed||generation!==this.generation)return aborted();
      this.active=request;
      try {
        const response=await this.api.read(request);
        if(this.disposed||generation!==this.generation)return aborted();
        if(response.ok&&(response.value.requestId!==request.requestId||response.value.sourceId!==request.sourceId||response.value.component!==request.component||
          response.value.origin.some((n,i)=>n!==request.origin[i])||response.value.size.some((n,i)=>n!==request.size[i])))return {ok:false,error:"Volume region reply does not match the requested region."};
        return response;
      } catch(error){return {ok:false,error:error instanceof Error?error.message:String(error)};}
      finally{if(this.active===request)this.active=null;}
    });
    this.tail=promise.then(()=>undefined);return promise;
  }
}
