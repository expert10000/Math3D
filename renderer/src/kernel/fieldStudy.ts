import {manufacturedPoisson,type PoissonGrid} from "../../../packages/core/src/mathematicalSparsePoisson";
import {inspectIntegralIdentities} from "../../../packages/core/src/mathematicalIntegralIdentities";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {compileMathematicalNumericExpression} from "../../../packages/core/src/mathematicalNumericEvaluator";

export type FieldInput=PoissonGrid & {orientation:1|-1};
export function checkFieldInput(input:FieldInput){
  if(!input||!["square","cylinder"].includes(input.domain)||![8,16,32,64,128,256].includes(input.n)||
    ![-1,1].includes(input.orientation))throw Error("Unsupported field configuration.");
}
export function runFieldStudy(input:FieldInput){
  checkFieldInput(input);
  const {n,domain,orientation}=input,cylinder=domain==="cylinder";
  const t0=performance.now();
  const parsed=parseMathematicalExpression(cylinder?"cos(u)*sin(v)":"sin(u)*sin(v)",
    [{id:"u",name:"u"},{id:"v",name:"v"}]);
  if(!parsed.ok)throw Error(parsed.diagnostic.message);
  const t1=performance.now(),plan=compileMathematicalNumericExpression(parsed.ast);
  const t2=performance.now(),grid=manufacturedPoisson(input);
  const convergence=convergenceRows(input,grid);
  const t3=performance.now();
  // Check a nine-point cross-section with the expression evaluator independently
  // of the manufactured solution used for the load.
  for(const i of [1,n/2,n-1])for(const j of [1,n/2,n-1]){
    const index=(j-1)*grid.width+i-(cylinder?0:1);
    const y=plan.evaluate({u:grid.du*i*(cylinder?1:Math.PI),v:Math.PI*j/n}).value;
    if(typeof y!=="number"||!Number.isFinite(y)||Math.abs(y-grid.exact[index])>1e-12)
      throw Error("Manufactured profile sample mismatch.");
  }
  const t4=performance.now(),identities=inspectIntegralIdentities(n,orientation);
  const t5=performance.now();
  const stride=cylinder?n:n+1;
  const positions=new Float32Array(3*stride*(n+1)),indices=new Uint32Array(6*n*n);
  for(let j=0;j<=n;j++)for(let i=0;i<stride;i++){
    const u=i*grid.du,v=j/n,k=j*stride+i;
    const z=j===0||j===n||(!cylinder&&(i===0||i===n))?0:grid.values[(j-1)*grid.width+i-(cylinder?0:1)];
    positions.set(cylinder?[Math.cos(u),Math.sin(u),v]:[u,v,z],3*k);
    if(i<n&&j<n){
      const b=j*stride+(i+1)%stride;
      indices.set([k,b,b+stride,k,b+stride,k+stride],6*(j*n+i));
    }
  }
  const t6=performance.now();
  return {input:{domain,n,orientation},grid,convergence,identities,positions,indices,stride,
    profile:{parse:t1-t0,compile:t2-t1,solve:t3-t2,evaluate:t4-t3,integrals:t5-t4,mesh:t6-t5}};
}
export type FieldResult=ReturnType<typeof runFieldStudy>;
export const fieldBuffers=(r:FieldResult)=>[r.positions.buffer,r.indices.buffer,r.grid.values.buffer,r.grid.exact.buffer];
export type FieldReply={result:FieldResult;sent:number}|{error:string};

export function fieldProbe(result:FieldResult,index:number){
  const {grid:g,stride,positions}=result;
  if(!Number.isInteger(index)||index<0||index>=g.size)throw Error("Choose an interior grid node.");
  const column=index%g.width,row=Math.floor(index/g.width);
  const i=column+(g.domain==="square"?1:0),j=row+1,vertex=j*stride+i;
  const value=g.values[index],exact=g.exact[index];
  return {index,column,row,vertex,u:i*g.du,v:j*g.dv,value,exact,error:value-exact,
    xyz:Array.from(positions.subarray(3*vertex,3*vertex+3))};
}

export function refinedProbe(result:FieldResult,index:number){
  const p=fieldProbe(result,index);
  const {domain,n,orientation}=result.input;
  if(n>=256)throw Error("Finest supported grid reached.");
  const offset=domain==="square"?1:0;
  return {input:{domain,n:n*2,orientation},index:(2*p.row+1)*(2*n-offset)+2*p.column+offset};
}

function convergenceRows(input:FieldInput,current:ReturnType<typeof manufacturedPoisson>){
  let previous:number|undefined;
  const rows=[];
  for(let n=Math.max(input.n/4,4);n<=input.n;n*=2){
    const g=n===input.n?current:manufacturedPoisson({...input,n});
    const {size,maxError,rms,relativeResidual}=g;
    const order=previous===undefined?null:Math.log2(previous/maxError);
    rows.push({n,size,maxError,rms,relativeResidual,order});
    previous=maxError;
  }
  return rows;
}
