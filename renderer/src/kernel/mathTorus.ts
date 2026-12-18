import type {Request} from "../../../src/shared/mathExecution";
import {createAtlasReference,createAtlasSurfaceDocument,sampleMathematicalSurfaceAtlas} from "@math3d/core";
import {runNativeGeometryStudy} from "../surfaceAnalysis/nativeGeometryStudy";
import {nativeGeometryQualificationSteps} from "../surfaceAnalysis/nativeGeometryQualification";

export function atlasTorus(input:string){
  if(!/^\d{1,3}(?:\.\d{1,4})?,\d{1,3}(?:\.\d{1,4})?$/.test(input))throw Error("Enter R,r as two positive decimals");
  const [R,r]=input.split(",").map(Number);
  return createAtlasReference("torus",{R,r});
}
export async function torusStudy(input:string,signal:AbortSignal){
  signal.throwIfAborted();
  const reference=atlasTorus(input);
  const surface=createAtlasSurfaceDocument(reference);
  const grid=sampleMathematicalSurfaceAtlas(surface,17,{}, {signal});
  if(grid.status!=="completed"||!grid.analytical.consistent||grid.analytical.compared!==289)
    throw Error("Atlas analytical comparison incomplete");
  const study=runNativeGeometryStudy(surface,{}, {signal});
  const steps=nativeGeometryQualificationSteps(study,surface,{signal});
  let result=steps.next();
  while(!result.done){
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    signal.throwIfAborted();
    result=steps.next();
  }
  const {report,reportHash}=result.value;
  const integral=report.smoothIntegral?.levels.at(-1);
  if(report.status!=="qualified"||!integral||!Number.isFinite(integral.area)||Math.abs(integral.areaRelativeError)>1e-8)
    throw Error("Torus qualification incomplete · "+report.status);
  const samples=[0,4,8].map(i=>{
    const s=grid.samples[i];
    return {point:s.point,values:s.values,reference:s.expected,normal:s.metric!.normal,
      metric:s.metric!.firstFundamentalForm,jacobian:s.differential!.jacobian};
  });
  return {reference,surface,reportHash,studyHash:study.reportHash,checks:report.checks,integral,
    refinement:report.refinement,levels:study.report.levels.map(l=>({side:l.side,checksum:l.meshChecksum,compared:l.compared})),
    samples,analytical:grid.analytical,side:grid.side,
    field:grid.samples.map(s=>({point:s.point,K:s.values.K,H:s.values.H,k1:s.values.k1,k2:s.values.k2}))};
}
export type TorusStudy=Awaited<ReturnType<typeof torusStudy>>;

// Clear the decimal scale before asking providers to solve r(R ± r)K = ±1.
export function torusEquation(study:TorusStudy,sign:1|-1):Request{
  const {R,r}=study.reference.parameters;
  const scale=10000;
  const a=BigInt(Math.round(R!*scale)),b=BigInt(Math.round(r!*scale));
  const coefficient=b*(a+BigInt(sign)*b);
  const target=BigInt(sign)*BigInt(scale)**2n;
  let u=coefficient,v=target<0n?-target:target;
  while(v){[u,v]=[v,u%v];}
  return {method:"rationalRoots",domain:"real",rows:[[String(-target/u),String(coefficient/u)]]};
}
