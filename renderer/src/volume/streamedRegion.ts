import type { VolumeDataset } from "../scene/datasets";
import type { VolumeStreamApi, VolumeStreamRequest, VolumeStreamRegion, VolumeStreamResponse, VolumeStreamSource } from "../../../src/shared/volumeStreaming";

/** A resident region, never a dense stand-in for the full file. */
export function streamedRegionDataset(source:VolumeStreamSource,region:VolumeStreamRegion):VolumeDataset {
  const m=source.metadata;
  if(!(region.values instanceof Float32Array||region.values instanceof Float64Array)||region.sourceId!==source.id||region.values.length!==region.size.reduce((p,n)=>p*n,1)||
      !Number.isSafeInteger(region.component)||region.component<0||region.component>=m.components||
      !region.size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=128&&Number.isSafeInteger(region.origin[i])&&region.origin[i]>=0&&region.origin[i]+n<=m.dimensions[i]))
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
