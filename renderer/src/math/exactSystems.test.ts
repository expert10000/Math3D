import {it,expect} from "vitest";
import {solveScalarRankCase as solve,solveTriangularSystem as system,makeExactInteger as I,parseMathematicalExpression} from "@math3d/core";
function ast(s:string){
  const p=parseMathematicalExpression(s,["x","y"].map(id=>({id,name:id})));
  if(!p.ok)throw Error(p.diagnostic.message);
  return p.ast;
}
it("keeps all rank cases for a*x=b",()=>{
  expect(solve(I("3"),I("1"))).toMatchObject({status:"unique",x:{numerator:"1",denominator:"3"}});
  expect(solve(I("0"),I("0")).status).toBe("free");
  expect(solve(I("0"),I("2"))).toMatchObject({status:"inconsistent",augmentedRank:1});
});
it("checks algebraic fibres, zero coefficients and excluded solutions",()=>{
  const p=ast("x*(x^2-2)");
  expect(system(p,ast("x*y-1")).fibres.map(f=>f.status)).toEqual(["unique","inconsistent","unique"]);
  expect(system(p,ast("x*y-x"),[ast("x^2-2")]).fibres.map(f=>f.status)).toEqual(["excluded","free","excluded"]);
  expect(()=>system(p,ast("y^2-x"))).toThrow();
});
