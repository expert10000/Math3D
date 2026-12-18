import {it,expect} from "vitest";
import {expandSparsePolynomial as expand,makeExactInteger as I,parseMathematicalExpression} from "@math3d/core";
const xy=["x","y"];
function ast(text:string){
  const r=parseMathematicalExpression(text,xy.map(id=>({id,name:id})));
  if(!r.ok)throw Error(r.diagnostic.message);
  return r.ast;
}
it("collects exact sparse terms with explicit lexicographic and graded orders",()=>{
  expect(expand(ast("(x+y)^3+x/2-x/2"),xy).terms).toEqual([1,3,3,1].map((n,i)=>
    ({powers:[3-i,i],coefficient:I(String(n))})));
  const f=ast("x+y^2");
  expect(expand(f,xy).terms?.[0].powers).toEqual([1,0]);
  expect(expand(f,xy,"graded-lex").terms?.[0].powers).toEqual([0,2]);
  expect(expand(f,["y","x"]).terms?.[0].powers).toEqual([2,0]);
  expect(()=>expand(f,["x","x"])).toThrow();
});
it("fails closed on each growth budget and variable denominators",()=>{
  for(const budget of [{terms:2},{products:2},{degree:3},{digits:1}])
    expect(expand(ast("(x+y)^6"),xy,"lex",budget).status).toBe("unsupported");
  expect(expand(ast("x/y"),xy).status).toBe("unsupported");
});
