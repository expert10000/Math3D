import {inspectDensity} from "./quantumDensity";
import {hermitianSpectrum,type SpectralScalar as Z} from "./spectralDynamics";

type Matrix=Z[][];
const mul=([a,b]:Z,[c,d]:Z):Z=>[a*c-b*d,a*d+b*c];
const conj=([a,b]:Z):Z=>[a,-b];
const sum=(n:number,term:(k:number)=>Z):Z=>{
  let x=0,y=0;
  for(let k=0;k<n;k++){const [a,b]=term(k);x+=a;y+=b;}
  return [x,y];
};
function hermitian(n:number,entry:(i:number,j:number)=>Z){
  const matrix:Matrix=Array.from({length:n},()=>[]);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    const [x,y]=entry(i,j);
    if(i===j&&Math.abs(y)>1e-12)throw Error("Non-real diagonal in channel result.");
    matrix[i][j]=[x,i===j?0:y];if(i!==j)matrix[j][i]=[x,-y];
  }
  return matrix;
}
const zero:Z=[0,0],one:Z=[1,0];
const pauli:Record<"X"|"Y"|"Z",Matrix>={
  X:[[zero,one],[one,zero]],Y:[[zero,[0,-1]],[[0,1],zero]],Z:[[one,zero],[zero,[-1,0]]]
};
const identity=[[one,zero],[zero,one]];
const scale=(a:Matrix,t:number):Matrix=>a.map(row=>row.map(([x,y])=>[x*t,y*t]));
export type QubitChannel="relaxation"|"dephasing"|"depolarization";

function targetMask(n:number,target:number){
  const bits=Math.log2(n);
  if(!Number.isInteger(bits)||!Number.isInteger(target)||target<0||target>=bits)
    throw Error("Choose an existing qubit in a 2, 4, 8 or 16 component state.");
  return 1<<(bits-1-target);
}
// Expand only the two indices touched by K. Qubit 0 is the most significant bit.
function transform(rho:Matrix,mask:number,operators:Matrix[]){
  return hermitian(rho.length,(i,j)=>sum(operators.length,k=>{
    const op=operators[k],left=op[Number(!!(i&mask))],right=op[Number(!!(j&mask))];
    return sum(2,a=>sum(2,b=>mul(mul(left[a],rho[(i&~mask)+a*mask][(j&~mask)+b*mask]),conj(right[b]))));
  }));
}
function kraus(channel:QubitChannel,p:number):Matrix[]{
  if(channel==="relaxation")return [
    [[one,zero],[zero,[Math.sqrt(1-p),0]]],[[zero,[Math.sqrt(p),0]],[zero,zero]]];
  if(channel==="dephasing")return [scale(identity,Math.sqrt(1-p/2)),scale(pauli.Z,Math.sqrt(p/2))];
  if(channel==="depolarization")return [scale(identity,Math.sqrt(1-3*p/4)),
    ...[pauli.X,pauli.Y,pauli.Z].map(a=>scale(a,Math.sqrt(p/4)))];
  throw Error("Unknown channel.");
}
export function applyQubitChannel(raw:unknown,channel:QubitChannel,p:number,target=0){
  if(!Number.isFinite(p)||p<0||p>1)throw Error("Channel strength must lie in [0,1].");
  const {matrix}=inspectDensity(raw),mask=targetMask(matrix.length,target);
  const ops=kraus(channel,p);
  let completeness=0;
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const [x,y]=sum(ops.length,k=>sum(2,a=>mul(conj(ops[k][a][i]),ops[k][a][j])));
    completeness=Math.max(completeness,Math.hypot(x-Number(i===j),y));
  }
  if(completeness>1e-12)throw Error("Kraus completeness failed.");
  const output=inspectDensity(transform(matrix,mask,ops));
  return {output,completeness,operatorCount:ops.length,target,channel,p};
}
