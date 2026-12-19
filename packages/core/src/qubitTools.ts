import type {SpectralScalar as Z} from "./spectralDynamics";

export type Matrix=Z[][];
export const mul=([a,b]:Z,[c,d]:Z):Z=>[a*c-b*d,a*d+b*c];
export const conj=([a,b]:Z):Z=>[a,-b];
export const sum=(n:number,term:(k:number)=>Z):Z=>{
  let x=0,y=0;
  for(let k=0;k<n;k++){const [a,b]=term(k);x+=a;y+=b;}
  return [x,y];
};
export function hermitian(n:number,entry:(i:number,j:number)=>Z){
  const matrix:Matrix=Array.from({length:n},()=>[]);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    const [x,y]=entry(i,j);
    if(i===j&&Math.abs(y)>1e-12)throw Error("Non-real diagonal in channel result.");
    matrix[i][j]=[x,i===j?0:y];if(i!==j)matrix[j][i]=[x,-y];
  }
  return matrix;
}
export const zero:Z=[0,0],one:Z=[1,0];
export const pauli:Record<"X"|"Y"|"Z",Matrix>={
  X:[[zero,one],[one,zero]],Y:[[zero,[0,-1]],[[0,1],zero]],Z:[[one,zero],[zero,[-1,0]]]
};
export const identity=[[one,zero],[zero,one]];

// Seeded Mulberry32 for numerical demonstrations.
export function shotStream(seed:number){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error("Seed must be an integer from 0 to 4294967295.");
  let stream=seed;
  return function uniform(){
    stream=(stream+0x6d2b79f5)>>>0;
    let x=Math.imul(stream^(stream>>>15),stream|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
