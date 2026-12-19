import {requireBoundedMathData} from "./mathematicalCertificate";

export type SpectralScalar = [number, number];
type Z = SpectralScalar;
type Matrix = Z[][];
const add = ([x,y]:Z,[u,v]:Z):Z => [x+u,y+v];
const sub = ([x,y]:Z,[u,v]:Z):Z => [x-u,y-v];
const mul = ([x,y]:Z,[u,v]:Z):Z => [x*u-y*v,x*v+y*u];
const scale = ([x,y]:Z,t:number):Z => [x*t,y*t];
const conj = ([x,y]:Z):Z => [x,-y];
const abs = (z:Z) => Math.hypot(...z);
const unit = (i:number,j:number):Z => [Number(i===j),0];
const grid = (n:number,f:(i:number,j:number)=>Z):Matrix =>
  Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>f(i,j)));
const adjoint = (a:Matrix) => grid(a.length,(i,j)=>conj(a[j][i]));
function product(a:Matrix,b:Matrix){
  return grid(a.length,(i,j)=>a[i].reduce<Z>((z,v,k)=>add(z,mul(v,b[k][j])),[0,0]));
}
const norm = (a:Matrix) => Math.hypot(...a.flat(2));
const distance = (a:Matrix,b:Matrix) => norm(grid(a.length,(i,j)=>sub(a[i][j],b[i][j])));

function scalar(value:unknown):Z {
  if(typeof value==="number")value=[value,0];
  if(!Array.isArray(value)||value.length!==2||![value[0],value[1]].every(x=>Number.isFinite(x)&&Math.abs(x)<=1e100))
    throw Error("Use finite real entries or [real, imaginary] pairs with components up to 1e100.");
  return [value[0],value[1]];
}
function square(raw:unknown) {
  requireBoundedMathData(raw);
  if(!Array.isArray(raw)||!raw.length||raw.length>16||
    !raw.every(row=>Array.isArray(row)&&row.length===raw.length))throw Error("Expected a square matrix of order 1 to 16.");
  return grid(raw.length,(i,j)=>scalar(raw[i][j]));
}

/** Cyclic complex Jacobi. Columns of vectors are orthonormal, including within degenerate eigenspaces. */
export function hermitianSpectrum(raw:unknown) {
  const matrix=square(raw),n=matrix.length;
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    if(matrix[i][j][0]!==matrix[j][i][0]||matrix[i][j][1]!==-matrix[j][i][1])
      throw Error("H must equal its conjugate transpose.");
  }
  const magnitude=Math.max(...matrix.flat().map(abs))||1;
  const original=grid(n,(i,j)=>matrix[i][j].map(x=>x/magnitude) as Z);
  const a=structuredClone(original),v=grid(n,unit);
  let sweeps=0;
  for(;sweeps<64;sweeps++){
    let rotated=false;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
      const r=abs(a[p][q]);
      if(r<=Number.EPSILON)continue;
      rotated=true;
      const half=(a[q][q][0]-a[p][p][0])/2;
      const t=(half<0?-r:r)/(Math.abs(half)+Math.hypot(half,r));
      const c=1/Math.hypot(1,t),s=scale(a[p][q],c*t/r);
      const rotate=(row:Z[])=>{
        const x=row[p],y=row[q];
        row[p]=sub(scale(x,c),mul(conj(s),y));
        row[q]=add(mul(s,x),scale(y,c));
      };
      for(let k=0;k<n;k++){
        rotate(v[k]);
        if(k===p||k===q)continue;
        rotate(a[k]);
        a[p][k]=conj(a[k][p]);a[q][k]=conj(a[k][q]);
      }
      a[p][p][0]-=t*r;a[q][q][0]+=t*r;
      a[p][q]=[0,0];a[q][p]=[0,0];
    }
    if(!rotated)break;
  }
  const order=a.map((_,i)=>i).sort((i,j)=>a[i][i][0]-a[j][j][0]);
  const diagonal=order.map(i=>a[i][i][0]);
  const vectors=grid(n,(i,j)=>v[i][order[j]]);
  const residual=distance(product(original,vectors),grid(n,(i,j)=>scale(vectors[i][j],diagonal[j])))/(norm(original)||1);
  const orthogonality=distance(product(adjoint(vectors),vectors),grid(n,unit));
  if(!(sweeps<64&&residual<=1e-12&&orthogonality<=1e-12))throw Error("Eigensystem failed its residual check.");
  return {matrix,vectors,values:diagonal.map(x=>x*magnitude),residual,orthogonality,sweeps};
}

function scaledGenerator(matrix:Matrix,t:number,unitary:boolean) {
  if(!Number.isFinite(t)||Math.abs(t)>128)throw Error("Choose a finite time between −128 and 128.");
  // Scale the norm once. Nine rounded copies of 64/9 otherwise add up to more than 64.
  const bound=Math.abs(t)*Math.max(...matrix.map(row=>row.reduce((sum,z)=>sum+abs(z),0)));
  if(bound>64)throw Error("Reduce time or matrix size so |t| times the maximum absolute row sum is at most 64.");
  const a=matrix.map(row=>row.map(x=>mul(x,unitary?[0,-t]:[t,0])));
  return {a,bound};
}

/** Scaling and squaring for general square complex matrices, including defective matrices. */
export function complexMatrixExponential(raw:unknown,t=1,unitary=false){
  const {a,bound}=scaledGenerator(square(raw),t,unitary);
  const n=a.length,squarings=Math.max(0,Math.ceil(Math.log2(bound*2)));
  const reduced=grid(n,(i,j)=>scale(a[i][j],2**-squarings));
  let sum=grid(n,unit),term=sum;
  for(let k=1;k<=18;k++){
    const next=product(term,reduced);
    term=grid(n,(i,j)=>scale(next[i][j],1/k));
    sum=grid(n,(i,j)=>add(sum[i][j],term[i][j]));
  }
  for(let i=0;i<squarings;i++)sum=product(sum,sum);
  if(!Number.isFinite(norm(sum)))throw Error("Nonfinite matrix exponential.");
  return {matrix:sum,squarings};
}
const phase=(value:number,t:number):Z=>[Math.cos(value*t),-Math.sin(value*t)];
function transform(vectors:Matrix,values:Z[]){
  return product(grid(values.length,(i,j)=>mul(vectors[i][j],values[j])),adjoint(vectors));
}
export function spectralExponential(raw:unknown,t:number,unitary=false){
  const {vectors,values,matrix}=hermitianSpectrum(raw);
  const independent=complexMatrixExponential(matrix,t,unitary);
  const factors=values.map<Z>(v=>unitary?phase(v,t):[Math.exp(t*v),0]);
  const result=transform(vectors,factors);
  const relativeError=distance(result,independent.matrix)/norm(result);
  const unitarity=unitary?distance(product(adjoint(result),result),grid(values.length,unit)):null;
  if(!(relativeError<=1e-10&&(unitarity===null||unitarity<=1e-10)))throw Error("Matrix exponential checks disagree.");
  return {matrix:result,factors,relativeError,unitarity,squarings:independent.squarings};
}

const apply = (a:Matrix,x:Z[]) => a.map(row=>row.reduce<Z>((z,c,k)=>add(z,mul(c,x[k])),[0,0]));
/** Dimensionless time, ℏ=1, constant Hermitian Hamiltonian in the supplied basis. */
export function evolveSpectralState(raw:unknown,initial:unknown,end:number,count=129){
  const {matrix,vectors,values}=hermitianSpectrum(raw);
  requireBoundedMathData(initial);
  if(!Array.isArray(initial)||initial.length!==matrix.length)throw Error("Supply one amplitude per basis state.");
  const start=Array.from(initial,scalar);
  if(Math.abs(Math.hypot(...start.flat())-1)>1e-12)throw Error("Initial state must have unit norm.");
  if(!(end>0)||!Number.isInteger(count)||count<2||count>513)throw Error("Choose a positive duration and 2–513 samples.");
  scaledGenerator(matrix,end,true);
  const coefficients=apply(adjoint(vectors),start);
  const samples=Array.from({length:count},(_,i)=>{
    const time=end*i/(count-1);
    const state=apply(vectors,coefficients.map((x,j)=>mul(x,phase(values[j],time))));
    const probabilities=state.map(x=>abs(x)**2);
    const energy=apply(matrix,state).reduce((sum,z,j)=>sum+mul(conj(state[j]),z)[0],0);
    return {time,state,probabilities,energy,normSquared:probabilities.reduce((s,p)=>s+p,0)};
  });
  const normDrift=Math.max(...samples.map(s=>Math.abs(s.normSquared-1)));
  const energyDrift=Math.max(...samples.map(s=>Math.abs(s.energy-samples[0].energy)));
  const reference=apply(complexMatrixExponential(matrix,end,true).matrix,start);
  const endpointError=Math.hypot(...reference.map((x,i)=>abs(sub(x,samples[count-1].state[i]))));
  if(!(normDrift<=1e-10&&energyDrift<=1e-10*Math.max(1,norm(matrix))&&endpointError<=1e-10))
    throw Error("Propagation failed conservation or endpoint checks.");
  return {samples,normDrift,energyDrift,endpointError};
}
