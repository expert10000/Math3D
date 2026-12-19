import {it} from "vitest";
import assert from "node:assert/strict";
import {assemblePoissonGrid,solveSparsePoisson,manufacturedPoisson} from "../../../packages/core/src/mathematicalSparsePoisson";
for(const domain of ["square","cylinder"] as const){
  it("converges at second order on the "+domain,()=>{
    const [a,b,c]=[16,32,64].map(n=>manufacturedPoisson({domain,n}));
    assert.ok(a.maxError/b.maxError>3.9&&b.maxError/c.maxError>3.9);
    assert.ok(c.relativeResidual<=1e-9&&c.maxError<.0004&&c.nonzeros<5*c.size);
    assert.ok(Math.abs(c.exact[domain==="square"?31*63+31:31*64]-1)<1e-13);
  });
}
it("couples the cylinder seam exactly once and solves a general load",()=>{
  const grid=assemblePoissonGrid({domain:"cylinder",n:12});
  const v=new Float64Array(grid.size);
  v[0]=1;
  assert.equal(grid.apply(v)[11],-1/(grid.du**2));
  assert.equal(solveSparsePoisson(grid,v,1).converged,false);
  const r=solveSparsePoisson(grid,v);
  assert.ok(r.converged&&r.iterations>1);
  const zero=solveSparsePoisson(grid,new Float64Array(grid.size));
  assert.equal(zero.iterations,0);
  assert.throws(()=>grid.apply(v,v));assert.throws(()=>solveSparsePoisson(grid,v.fill(NaN)));
  assert.throws(()=>assemblePoissonGrid({domain:"square",n:257}));
});
