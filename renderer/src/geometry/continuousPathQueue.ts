import type {GeodesicSurfacePathRequest,GeodesicSurfacePathResponse} from "@math3d/core";
type Request=Omit<GeodesicSurfacePathRequest,"jobId">;
/** The shared native service cannot interrupt an in-flight call: retain at most one latest waiting job. */
export class ContinuousPathQueue{
  private active=false;
  private generation=0;
  private pending:{request:Request;generation:number;resolve:(value:GeodesicSurfacePathResponse|null)=>void}|null=null;
  private readonly run:(request:Request)=>Promise<GeodesicSurfacePathResponse>;
  constructor(run:(request:Request)=>Promise<GeodesicSurfacePathResponse>){this.run=run;}
  cancel(){this.generation++;this.pending?.resolve(null);this.pending=null;}
  submit(request:Request):Promise<GeodesicSurfacePathResponse|null>{
    this.cancel();return new Promise(resolve=>{this.pending={request,generation:this.generation,resolve};this.pump();});
  }
  private pump(){
    if(this.active||!this.pending)return;const task=this.pending;this.pending=null;this.active=true;
    void Promise.resolve().then(()=>this.run(task.request)).catch(error=>({ok:false as const,error:error instanceof Error?error.message:String(error)})).then(result=>{
      task.resolve(task.generation===this.generation?result:null);
    }).finally(()=>{this.active=false;this.pump();});
  }
}
