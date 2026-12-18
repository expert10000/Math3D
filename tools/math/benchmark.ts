import { arch, cpus, platform, release, totalmem } from "node:os";
import { analyzeMathematicalSurfaceTopology, structuralHash } from "@math3d/core";
import { defaults, executeMath, local, type Inventory } from "../../renderer/src/kernel/mathRuntime";
import { parseOperation } from "../../renderer/src/kernel/mathProviders";
import { curvature, surfaces } from "../../renderer/src/kernel/mathSurface";
import { validRequest, type MathBridge, type Provider, type Method } from "../../packages/core/src/mathExecution";

const mesh={positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
type Fixture={id:string;method:Method|"topology"|keyof typeof surfaces;text:string;expected:unknown;tolerance?:number};
export const corpus:Fixture[]=[
  {id:"arithmetic",method:"simplify",text:"1/2+1/3",expected:["5/6"]},
  {id:"algebra",method:"expand",text:"(x+1)^2",expected:["1","2","1"]},
  {id:"derivative",method:"differentiate",text:"x^3-3*x+1",expected:["-3","0","3"]},
  {id:"primitive",method:"integrate",text:"3*x^2",expected:["0","0","0","1"]},
  {id:"integral",method:"quadrature",text:"x^2",expected:1/3,tolerance:1e-10},
  {id:"roots",method:"rationalRoots",text:"x^2-1",expected:["-1","1"]},
  {id:"matrix",method:"determinant",text:"1 2;3 4",expected:"-2"},
  {id:"Euler",method:"topology",text:JSON.stringify(mesh),expected:2},
  ...(["sphere","torus","catenoid"] as const).map((method,i)=>({id:method,method,
    text:JSON.stringify([surfaces[method],0,0]),expected:[.25,1/12,-1][i],tolerance:1e-10})),
  {id:"unsupported",method:"evaluate50",text:"x",expected:"unsupported"},
  {id:"cancellation",method:"differentiate",text:"x",expected:"cancelled"},
];
async function sample(f:Fixture,provider:Provider,inventory:Inventory,bridge?:MathBridge){
  if(f.method==="topology"){
    const result=analyzeMathematicalSurfaceTopology(mesh);
    if(result.status!=="completed")throw Error(result.reason);
    return result.eulerCharacteristic;
  }
  if(f.method==="torus"||f.method==="sphere"||f.method==="catenoid")return curvature(f.method);
  const request=parseOperation(f.text,f.method,"real");
  const controller=new AbortController();
  if(f.id==="cancellation")controller.abort();
  try {
    const run=await executeMath(request,{...defaults,provider,offline:provider!=="wolfram"},inventory,bridge,controller.signal);
    if(run.primary.evidence.check.status==="discrepant")throw Error("Verification failed");
    const value=run.primary.output.value;
    return f.method==="quadrature"?(value as number[])[0]:value;
  }catch(e){
    if(e===controller.signal.reason)return "cancelled";
    if(f.id==="unsupported"&&!validRequest(provider,request)&&String(e).includes("unsupported"))return "unsupported";
    throw e;
  }
}
export async function benchmark(count=5,fixtures=corpus,provider:Provider="native",inventory:Inventory=local,bridge?:MathBridge){
  if(!Number.isInteger(count)||count<2||count>1000)throw Error("Expected 2–1000 warm trials");
  const rows=[];
  for(const f of fixtures){
    const base={...f,provider,version:inventory[provider]?.version,inputBytes:Buffer.byteLength(f.text)};
    const nativeOnly=f.method==="topology"||Object.hasOwn(surfaces,f.method)||f.id==="unsupported";
    if(!inventory[provider]?.available){rows.push({...base,status:"unavailable"});continue;}
    if(provider!=="native"&&(nativeOnly||!validRequest(provider,parseOperation(f.text,f.method as Method,"real")))){
      rows.push({...base,status:"skipped"});continue;
    }
    const times:number[]=[];
    let actual:unknown;
    try{
      for(let i=0;i<=count;i++){
        const start=performance.now();
        actual=await sample(f,provider,inventory,bridge);
        const elapsed=performance.now()-start;
        if(f.tolerance===undefined?JSON.stringify(actual)!==JSON.stringify(f.expected):
          typeof actual!=="number"||!Number.isFinite(actual)||Math.abs(actual-Number(f.expected))>f.tolerance)
          throw Error("Reference mismatch");
        times.push(elapsed);
      }
      const [firstMs,...warmMs]=times;
      const sorted=[...warmMs].sort((a,b)=>a-b);
      rows.push({...base,status:"pass",actual,firstMs,warmMs,n:count,
        medianMs:(sorted[(count-1)>>1]+sorted[count>>1])/2,p95Ms:sorted[Math.ceil(.95*count)-1]});
    }catch(error){rows.push({...base,status:"failed",actual,error:String(error)});}
  }
  return {schema:"math3d.benchmark/1",seed:0,corpusHash:structuralHash(fixtures),count,
    host:{platform:platform(),release:release(),arch:arch(),cpu:cpus()[0]?.model,cores:cpus().length,
      memoryBytes:totalmem(),node:process.version,processPeakKiB:process.resourceUsage().maxRSS},
    reference:"Fixed analytic answers. All adapters share Math3D normalization and checks.",rows};
}
export function csv(report:Awaited<ReturnType<typeof benchmark>>){
  const keys=["id","method","provider","version","inputBytes","status","firstMs","n","medianMs","p95Ms"];
  return [keys.join(","),...report.rows.map(r=>keys.map(k=>'"'+String(Reflect.get(r,k)??"").replaceAll('"','""')+'"').join(","))].join("\n");
}
