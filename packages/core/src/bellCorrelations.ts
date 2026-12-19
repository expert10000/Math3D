import {pairMoments} from "./pairTomography";
import {densityEntanglement,inspectDensity} from "./quantumDensity";
import {hermitianSpectrum,type SpectralScalar as Z} from "./spectralDynamics";
import {conj,hermitian,mul,sum,zero} from "./qubitTools";

type Axis=readonly number[];
export type BellSettings=readonly [Axis,Axis,Axis,Axis];
type Moments=ReturnType<typeof pairMoments>;
const tol=1e-12;
const dot=(x:Axis,y:Axis)=>x.reduce((s,v,i)=>s+v*y[i],0);
const apply=(t:number[][],x:Axis)=>t.map(row=>dot(row,x));
function unit(v:Axis){
  if(!Array.isArray(v)||v.length!==3||![v[0],v[1],v[2]].every(Number.isFinite))
    throw Error("Use three finite direction components.");
  const scale=Math.max(...v.map(Math.abs));
  if(!scale)throw Error("Measurement direction cannot be zero.");
  const w=v.map(x=>x/scale),norm=Math.hypot(...w);
  return w.map(x=>x/norm);
}
function measure(m:Moments,a:Axis,b:Axis){
  const x=unit(a),y=unit(b),alice=dot(x,m.alice),bob=dot(y,m.bob);
  const correlation=dot(x,apply(m.tensor,y));
  // Sign order ++, +-, -+, -- matches pair tomography.
  const probabilities=[0,1,2,3].map(i=>{
    const u=i&2?-1:1,v=i&1?-1:1;
    return Math.max(0,Math.min(1,(1+u*alice+v*bob+u*v*correlation)/4));
  });
  return {alice,bob,correlation,probabilities};
}
export function measurePair(input:unknown,a:Axis,b:Axis){
  return measure(pairMoments(input),a,b);
}

function evaluate(m:Moments,settings:BellSettings){
  if(!Array.isArray(settings)||settings.length!==4)throw Error("Supply A, A′, B, B′.");
  const [a,c,b,d]=settings;
  const terms=[measure(m,a,b),measure(m,a,d),measure(m,c,b),measure(m,c,d)];
  const [x,y,z,w]=terms.map(t=>t.correlation);
  const value=x+y+z-w;
  return {terms,value,violates:Math.abs(value)>2+tol};
}
export function chsh(input:unknown,settings:BellSettings){
  return evaluate(pairMoments(input),settings);
}

/** Horodecki optimum for projective spin measurements. Use T v directly
 * for the singular lengths so rank-one states need no division by zero. */
export function optimalCHSH(input:unknown){
  const m=pairMoments(input),t=m.tensor;
  const gram=hermitian(3,(i,j)=>[t.reduce((s,row)=>s+row[i]*row[j],0),0]);
  const {vectors}=hermitianSpectrum(gram);
  const [v,w]=[2,1].map(k=>vectors.map(row=>row[k][0]));
  const x=apply(t,v),y=apply(t,w);
  const p=Math.hypot(...x),q=Math.hypot(...y),length=Math.hypot(p,q);
  const axis=(sign:number)=>length?unit(v.map((z,i)=>p*z+sign*q*w[i])):v;
  const settings:BellSettings=[p?unit(x):[1,0,0],q?unit(y):[0,1,0],axis(1),axis(-1)];
  const maximum=2*length,achieved=evaluate(m,settings).value;
  if(Math.abs(maximum-achieved)>1e-10)throw Error("CHSH settings failed the attainment check.");
  return {settings,maximum,achieved,violates:maximum>2+tol};
}

/** Wootters spin flip. Singular values of sqrt(P) V† (Y⊗Y) V* sqrt(P)
 * via a Hermitian dilation avoid squaring the condition number. */
export function pairEntanglement(input:unknown){
  const {matrix}=inspectDensity(input);
  if(matrix.length!==4)throw Error("Expected a two-qubit density matrix.");
  const {vectors:v,values}=hermitianSpectrum(matrix);
  const roots=values.map(x=>x>16*Number.EPSILON?Math.sqrt(x):0);
  const overlap=roots.map((x,i)=>roots.map((y,j)=>sum(4,k=>{
    const scale=(k===0||k===3?-1:1)*x*y;
    return mul([scale,0],conj(mul(v[k][i],v[3-k][j])));
  })));
  const block=hermitian(8,(i,j):Z=>i>=4&&j<4?conj(overlap[j][i-4]):zero);
  const [a,b,c,d]=hermitianSpectrum(block).values.reverse();
  const concurrence=Math.min(1,Math.max(0,a-b-c-d));
  const ppt=densityEntanglement(matrix,2);
  const lambda=ppt.negative?ppt.values[0]:0;
  // Partial transpose is affine under admixture of I/4. T scales by (1-p).
  const {maximum,violates}=optimalCHSH(matrix);
  return {concurrence,negativity:ppt.negativity,entangled:ppt.negative,maximum,
    entanglementLimit:-4*lambda/(1-4*lambda)||0,chshLimit:violates?1-2/maximum:0};
}

export function noisyPair(input:unknown,p:number){
  if(!Number.isFinite(p)||p<0||p>1)throw Error("White noise must lie in [0,1].");
  const {matrix}=inspectDensity(input);
  if(matrix.length!==4)throw Error("Expected a two-qubit density matrix.");
  return hermitian(4,(i,j)=>{
    const [x,y]=matrix[i][j];
    return [(1-p)*x+(i===j?p/4:0),(1-p)*y];
  });
}
