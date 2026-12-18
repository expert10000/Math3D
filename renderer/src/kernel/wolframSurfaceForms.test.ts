import {it,expect} from "vitest";
import {makeExactInteger as I,parseMathematicalExpression} from "@math3d/core";
import {compareSurfaceForms as compare} from "./wolframSurfaceForms";
const node=(text:string)=>{
  const result=parseMathematicalExpression(text,["u","v"].map(id=>({id,name:id})));
  if(!result.ok)throw Error(result.diagnostic.message);
  return result.ast.root;
};
function fixture(){
  const patch=(id:string,a:string,b:string)=>({id,domain:id==="sphere"?"real, -pi/2 < v < pi/2":"real",
    first:a.split(";").map(node),second:b.split(";").map(node)});
  const saddle=patch("saddle","1+v^2;u*v;1+u^2","0;0;0");
  saddle.second[1]={kind:"multiply",args:[I("-1"),{kind:"power",base:node("1+u^2+v^2"),
    exponent:{kind:"rational",numerator:"-1",denominator:"2"}}]};
  return {version:1,provider:"wolfram",radius:3,tube:1,orientation:"Xu-cross-Xv",secondConvention:"-normal.dot(Xij)",
    patches:[patch("plane","4;2;10","0;0;0"),patch("sphere","9*cos(v)^2;0;9","3*cos(v)^2;0;3"),
      patch("cylinder","9;0;1","3;0;0"),saddle,patch("torus","(3+cos(v))^2;0;1","(3+cos(v))*cos(v);0;1")]};
}
it("checks all six form entries at 27 regular points including parabolic and inner torus rings",()=>{
  const results=compare(fixture());
  expect(results.checks.reduce((n,x)=>n+x.entries,0)).toBe(162);
});
it("rejects omitted chart boundaries, wrong signs, undeclared coordinates and mismatched input",()=>{
  const bad=fixture();bad.patches[1].domain="real";
  expect(()=>compare(bad)).toThrow(/domain/);
  const changed=fixture();changed.patches[2].second[0]=I("-3");
  expect(()=>compare(changed)).toThrow(/mismatch/);
  const unknown=fixture();unknown.patches[0].first[0]={kind:"symbol",id:"z"};
  expect(()=>compare(unknown)).toThrow();
  expect(()=>compare(fixture(),{radius:4,tube:1})).toThrow(/input/);
  expect(()=>compare({...fixture(),orientation:"Xv-cross-Xu"})).toThrow();
});
