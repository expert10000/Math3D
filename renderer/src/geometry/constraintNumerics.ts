export type ResidualFunction=(x:number[])=>number[];
const norm2=(x:number[])=>x.reduce((s,v)=>s+v*v,0);
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);

export function numericalJacobian(evaluate:ResidualFunction,x:number[]) {
  const base=evaluate(x);
  const j=base.map(()=>Array<number>(x.length).fill(0));
  for(let k=0;k<x.length;k++){
    const h=1e-5*Math.max(1,Math.abs(x[k]));
    const a=x.slice(),b=x.slice();a[k]+=h;b[k]-=h;
    const p=evaluate(a),m=evaluate(b);
    if(p.length!==base.length||m.length!==base.length) throw Error("Residual structure changed.");
    for(let i=0;i<base.length;i++)j[i][k]=(p[i]-m[i])/(2*h);
  }
  if(j.some(r=>r.some(v=>!Number.isFinite(v))))throw Error("Nonfinite Jacobian.");
  return j;
}

/** Pivoted, twice-reorthogonalized row Gram-Schmidt. Rank is local and tolerance-dependent. */
export function numericalRank(matrix:number[][],relativeTolerance=1e-7) {
  const rows=matrix.map(r=>r.slice());
  const scale=Math.sqrt(Math.max(0,...rows.map(norm2)));
  if(!scale)return 0;
  const tolerance=Math.max(scale*relativeTolerance,1e-10);
  let rank=0;
  for(let k=0;k<rows.length;k++){
    let p=k;
    for(let i=k+1;i<rows.length;i++)if(norm2(rows[i])>norm2(rows[p]))p=i;
    [rows[p],rows[k]]=[rows[k],rows[p]];
    const length=Math.sqrt(norm2(rows[k]));
    if(length<=tolerance)break;
    const q=rows[k].map(v=>v/length);rank++;
    for(let i=k+1;i<rows.length;i++)for(let pass=0;pass<2;pass++){
      const projection=dot(rows[i],q);
      for(let j=0;j<q.length;j++)rows[i][j]-=projection*q[j];
    }
  }
  return rank;
}
function linearSolve(matrix:number[][],rhs:number[]) {
  const n=rhs.length,a=matrix.map((row,i)=>[...row,rhs[i]]);
  for(let k=0;k<n;k++){
    let p=k;
    for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
    [a[p],a[k]]=[a[k],a[p]];
    if(Math.abs(a[k][k])<1e-16)return null;
    for(let i=k+1;i<n;i++){
      const f=a[i][k]/a[k][k];
      for(let j=k+1;j<=n;j++)a[i][j]-=f*a[k][j];
    }
  }
  const x=Array<number>(n).fill(0);
  for(let i=n-1;i>=0;i--)x[i]=(a[i][n]-dot(a[i].slice(i+1,n),x.slice(i+1)))/a[i][i];
  return x.every(Number.isFinite)?x:null;
}

export type LeastSquaresResult={x:number[];residual:number[];iterations:number;converged:boolean;reason:string};
/** Damped Gauss–Newton/Levenberg–Marquardt. Reject non-improving steps. */
export function leastSquares(evaluate:ResidualFunction,initial:number[],accepted:(r:number[])=>boolean,maxIterations=48):LeastSquaresResult {
  let x=initial.slice(),r=evaluate(x),cost=norm2(r),lambda=1e-4,iterations=0,reason="Iteration limit";
  if(!Number.isFinite(cost))throw Error("Nonfinite residual.");
  for(;iterations<maxIterations&&!accepted(r);iterations++){
    if(!x.length){reason="No movable degrees of freedom";break;}
    const j=numericalJacobian(evaluate,x),n=x.length;
    const normal=Array.from({length:n},()=>Array<number>(n).fill(0)),g=Array<number>(n).fill(0);
    for(let i=0;i<j.length;i++)for(let k=0;k<n;k++){
      g[k]+=j[i][k]*r[i];
      for(let l=k;l<n;l++)normal[k][l]+=j[i][k]*j[i][l];
    }
    for(let k=0;k<n;k++)for(let l=0;l<k;l++)normal[k][l]=normal[l][k];
    let improved=false;
    for(let attempt=0;attempt<10;attempt++){
      const damped=normal.map((row,i)=>row.map((v,k)=>v+(i===k?lambda*Math.max(1,normal[i][i]):0)));
      const step=linearSolve(damped,g.map(v=>-v));
      if(!step){lambda*=10;continue;}
      // Bound the trust region. The caller uses normalized translation, radians and log scale.
      const size=Math.sqrt(norm2(step)),factor=size>2?2/size:1;
      const next=x.map((v,i)=>v+factor*step[i]);
      let trial:number[];
      try{trial=evaluate(next);}catch{lambda*=10;continue;}
      const nextCost=norm2(trial);
      if(Number.isFinite(nextCost)&&nextCost<cost){
        x=next;r=trial;cost=nextCost;lambda=Math.max(1e-12,lambda/3);improved=true;break;
      }
      lambda*=10;
    }
    if(!improved){reason="No improving damped step";break;}
  }
  const converged=accepted(r);
  return {x,residual:r,iterations,converged,reason:converged?"Residual tolerance reached":reason};
}
