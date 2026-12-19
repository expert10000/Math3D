import {compileMathematicalNumericExpression,createNativeCommandSession,type MathematicalAst} from "@math3d/core";

export function languageFixture(kind:"calculuscmd"|"algebracmd"){
  const session=createNativeCommandSession(),grid=[-2,-1,-.5,0,.5,1,2],series:Record<string,number[]>={};
  function value(source:string){
    const r=session.run(source);
    if(!r||typeof r!=="object"||!("kind" in r)||r.kind!=="Symbolic"||r.conditions?.length)
      throw Error("Expected an unconditional symbolic value.");
    return r;
  }
  function evaluate(ast:MathematicalAst,x:number){
    const v=compileMathematicalNumericExpression(ast).evaluate(ast.symbols.length?{x}:{}).value;
    if(typeof v!=="number"||!Number.isFinite(v))throw Error("Invalid sample.");
    return v===0?0:v;
  }
  function sample(source:string){
    const ast=value(source).ast;
    if(!ast)throw Error("Missing expression.");
    return grid.map(x=>evaluate(ast,x));
  }
  if(kind==="calculuscmd"){
    session.run("a=3; f[x_] := a x^2 + Sin[x]");
    series.first=sample("D[f[x],x]");
    series.second=sample("D[f[x],{x,2}]");
    series.identity=sample("Simplify[Sin[x]^2+Cos[x]^2]");
    series.replacement=grid.map(x=>evaluate(value("x^3-2 x /. x -> "+x).ast!,0));
    session.run("a=5");
    series.rebound=sample("D[f[x],x]");
  }else{
    series.expanded=sample("Expand[(x+1)^5]");
    const factors=value("Factor[x^4-1]").text;
    series.factored=sample("Simplify["+factors+"]");
    series.roots=["x^2-5 x+6==0","2 x==1","x^2==4"].flatMap(eq=>{
      const roots=value("Solve["+eq+",x,Reals]").solutions;
      if(!roots)throw Error("Missing solutions.");
      return roots.map(r=>evaluate(r,0)).sort((a,b)=>a-b);
    });
    series.realCount=[value("Solve[x^2+1==0,x,Reals]").solutions!.length];
  }
  return {version:1,fixture:kind==="calculuscmd"?"language/calculus":"language/algebra",basis:["x"],digits:15,grid,series};
}
