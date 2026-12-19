export type PoissonDomain="square"|"cylinder";
export type PoissonGrid={domain:PoissonDomain;n:number};
const dot=(a:Float64Array,b:Float64Array)=>{
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
  return sum;
};

/** Five-point negative Laplacian stored by row. Dirichlet nodes are eliminated.
 * On the unit cylinder u measures arc length and the seam has one shared node. */
export function assemblePoissonGrid({domain,n}:PoissonGrid){
  if(!["square","cylinder"].includes(domain)||!Number.isInteger(n)||n<4||n>256)
    throw Error("Choose square or cylinder with 4 to 256 subdivisions.");
  const periodic=domain==="cylinder",width=periodic?n:n-1,size=width*(n-1);
  const du=(periodic?2*Math.PI:1)/n,dv=1/n,a=1/(du*du),b=n*n;
  const offsets=new Uint32Array(size+1),columns=new Uint32Array(5*size),weights=new Float64Array(5*size);
  let count=0;
  function add(column:number,value:number){columns[count]=column;weights[count++]=value;}
  for(let k=0;k<size;k++){
    const i=k%width;
    offsets[k]=count;
    add(k,2*(a+b));
    if(i>0)add(k-1,-a);else if(periodic)add(k+width-1,-a);
    if(i+1<width)add(k+1,-a);else if(periodic)add(k-width+1,-a);
    if(k>=width)add(k-width,-b);
    if(k+width<size)add(k+width,-b);
  }
  offsets[size]=count;
  const coordinates=(k:number):[number,number]=>[(k%width+(periodic?0:1))*du,(Math.floor(k/width)+1)*dv];
  function apply(input:Float64Array,out=new Float64Array(size)){
    if(input.length!==size||out.length!==size||input.buffer===out.buffer)throw Error("Expected distinct vectors of grid size.");
    for(let i=0;i<size;i++){
      let total=0;
      for(let j=offsets[i];j<offsets[i+1];j++)total+=weights[j]*input[columns[j]];
      out[i]=total;
    }
    return out;
  }
  return {domain,n,width,size,du,dv,coordinates,apply,nonzeros:count,
    boundary:periodic?"Periodic u, zero Dirichlet at both rims":"Zero Dirichlet on all four sides"};
}

/** Conjugate gradients with a true residual check before accepting a solution. */
export function solveSparsePoisson(grid:ReturnType<typeof assemblePoissonGrid>,rhs:Float64Array,maxSteps=10*grid.n){
  if(rhs.length!==grid.size||!rhs.every(Number.isFinite)||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>10*grid.n)
    throw Error("Invalid Poisson load or iteration limit.");
  const values=new Float64Array(grid.size),r=rhs.slice(),p=r.slice(),ap=new Float64Array(grid.size);
  const norm=Math.sqrt(dot(rhs,rhs));
  if(!Number.isFinite(norm)||(norm===0&&rhs.some(v=>v!==0)))throw Error("Load outside numerical range.");
  let rr=dot(r,r),iterations=0;
  while(Math.sqrt(rr)>norm*1e-10&&iterations<maxSteps){
    grid.apply(p,ap);
    const denominator=dot(p,ap);
    if(!(denominator>0&&Number.isFinite(denominator)))throw Error("Nonpositive or nonfinite search direction.");
    const alpha=rr/denominator;
    for(let i=0;i<r.length;i++){values[i]+=alpha*p[i];r[i]-=alpha*ap[i];}
    const next=dot(r,r);
    for(let i=0;i<p.length;i++)p[i]=r[i]+(next/rr)*p[i];
    rr=next;iterations++;
  }
  grid.apply(values,ap);
  for(let i=0;i<r.length;i++)r[i]=rhs[i]-ap[i];
  const relativeResidual=Math.sqrt(dot(r,r))/(norm||1);
  if(!Number.isFinite(relativeResidual))throw Error("Nonfinite residual.");
  return {values,relativeResidual,iterations,converged:relativeResidual<=1e-9};
}

export function manufacturedPoisson(input:PoissonGrid){
  const grid=assemblePoissonGrid(input);
  const {n,domain,nonzeros,boundary,size,width,du,dv}=grid;
  const periodic=domain==="cylinder";
  const exact=Float64Array.from({length:size},(_,k)=>{
    const [u,v]=grid.coordinates(k);
    return (periodic?Math.cos(u):Math.sin(Math.PI*u))*Math.sin(Math.PI*v);
  });
  const rhs=exact.map(v=>v*(Math.PI**2+(periodic?1:Math.PI**2)));
  const solution=solveSparsePoisson(grid,rhs);
  if(!solution.converged)throw Error("Poisson residual exceeded the accepted tolerance.");
  let maxError=0,total=0;
  solution.values.forEach((v,i)=>{
    const e=v-exact[i];maxError=Math.max(maxError,Math.abs(e));total+=e*e;
  });
  return {n,domain,nonzeros,boundary,size,width,du,dv,...solution,exact,maxError,rms:Math.sqrt(total/size)};
}
