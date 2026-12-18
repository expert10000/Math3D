import {expect,it} from "vitest";
import {certifyArithmeticRoot,encloseArithmetic,multiplyExact,subtractExact,compareExact,decimalGrid,evaluateWithPrecision as run,makeExactInteger as I,
  makeExactRational as Q,parseMathematicalExpression} from "@math3d/core";
function ast(s:string){
  const p=parseMathematicalExpression(s,[{id:"x",name:"x"}]);
  if(!p.ok)throw Error(p.diagnostic.message);
  return p.ast;
}
it("exposes binary cancellation and refuses to recover digits from a float",()=>{
  const expression=ast("(x+1)-x");
  expect(run(expression,{mode:"binary64"},{x:1e16}).value).toBe(0);
  for(const policy of [{mode:"exact"},{mode:"decimal",places:34}] as const){
    expect(compareExact(run(expression,policy,{x:I("10000000000000000")}).value,I("1"))).toBe(0);
    expect(()=>run(expression,policy,{x:1e16})).toThrow();
    expect(()=>run(ast("0.1+x"),policy,{x:I("1")})).toThrow();
  }
});
it("rounds on a bounded decimal grid with symmetric ties to even",()=>{
  for(const [n,e] of [["5","2"],["7","4"],["-5","-2"],["-7","-4"]])
    expect(compareExact(decimalGrid(Q(n,"20"),1,"nearest-even"),Q(e,"10"))).toBe(0);
  const r=run(ast("1/3"),{mode:"decimal",places:40});
  expect(compareExact(r.value,Q("3".repeat(40),"1"+"0".repeat(40)))).toBe(0);
  expect(()=>run(ast("1/3"),{mode:"decimal",places:65})).toThrow();
});

it("encloses √2 using exact endpoint signs and an outward-rounded residual",()=>{
  const r=certifyArithmeticRoot(ast("x^2-2"),"x",{lower:I("1"),upper:I("2")},16);
  if(r.status!=="enclosed")throw Error(r.reason);
  const {lower,upper}=r.bracket;
  expect(compareExact(multiplyExact(lower,lower),I("2"))).toBe(-1);
  expect(compareExact(multiplyExact(upper,upper),I("2"))).toBe(1);
  expect(compareExact(subtractExact(upper,lower),Q("1","10000000000000000"))).toBeLessThanOrEqual(0);
  expect(compareExact(r.residual.lower,I("0"))).toBeLessThanOrEqual(0);
  expect(compareExact(r.residual.upper,I("0"))).toBeGreaterThanOrEqual(0);
});
it("rounds division outwards and refuses discontinuous or unsupported brackets",()=>{
  const b={lower:I("-1"),upper:I("1")};
  const r=encloseArithmetic(ast("x/3"),"x",b,2);
  expect(compareExact(r.lower,Q("-34","100"))).toBe(0);
  expect(compareExact(r.upper,Q("34","100"))).toBe(0);
  for(const s of ["1/x","(x^2-1)/(x-1)","sin(x)","x^2+1"])
    expect(certifyArithmeticRoot(ast(s),"x",b).status).toBe("unknown");
  expect(certifyArithmeticRoot(ast("x-1"),"x",b).status).toBe("enclosed");
});
