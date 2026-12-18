import {it,expect} from "vitest";
import {checkedRealPrimitive as integrate,parseMathematicalExpression,makeExactInteger as I,formatMathematicalExpression as show} from "@math3d/core";
function run(text:string,interval?:[ReturnType<typeof I>,ReturnType<typeof I>]){
  const p=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
  if(!p.ok)throw Error(p.diagnostic.message);
  return integrate(p.ast,"x",interval);
}
it("checks substitution against the derivative of the inner polynomial",()=>{
  const r=run("2*x*cos(x^2)");
  expect(r.status).toBe("verified");
  expect(show(r.expression!)).toContain("sin");
  expect(run("3*x*cos(x^2)").status).toBe("unsupported");
  expect(run("2*x*sin(x^2)").status).toBe("verified");
  expect(run("exp(x)").status).toBe("verified");
});
it("checks partial fractions on each connected component and refuses crossings",()=>{
  const r=run("1/x");
  expect(r.status).toBe("verified");
  expect(show(r.expression!)).toContain("abs");
  expect(r.intervals).toHaveLength(2);
  expect(run("(x^3+1)/(x^2-4)").intervals).toHaveLength(3);
  expect(run("1/x",[I("1"),I("-1")]).status).toBe("excluded");
  expect(run("(x^2-1)/(x-1)",[I("1"),I("3")]).status).toBe("excluded");
  expect(run("1/x",[I("-2"),I("-1")]).status).toBe("verified");
  expect(run("1/(x^2+1)").status).toBe("unsupported");
  expect(run("1/x^2").status).toBe("unsupported");
});
