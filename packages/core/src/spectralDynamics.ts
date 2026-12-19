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
