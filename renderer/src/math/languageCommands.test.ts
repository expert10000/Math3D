import {it} from "vitest";
import assert from "node:assert/strict";
import {languageProfiles,openLanguageBuffer,saveLanguageBuffer,readCommandHistory,validateReservedHeads} from "../../../packages/core/src/languageDocument";
it("L02 preserves host, bytes, metadata and separate sessions without inference or execution",()=>{
  const bytes=new TextEncoder().encode("\ufeffshow\r\n");
  for(const grammar of ["scene-script","journey","math3d"] as const){
    const doc=openLanguageBuffer(bytes,grammar,"tab-"+grammar,"session-"+grammar);
    assert.deepEqual(saveLanguageBuffer(doc).bytes,bytes);
    assert.equal(saveLanguageBuffer(doc,"show x").metadata.grammar,grammar);
    assert.equal(doc.text,"\ufeffshow\r\n");
  }
  assert.throws(()=>openLanguageBuffer(bytes,undefined,"a","b"));
  const future=openLanguageBuffer(bytes,undefined,"a","b",{version:2,grammar:"math3d",profiles:languageProfiles});
  assert.ok(future.readOnly);assert.throws(()=>saveLanguageBuffer(future));
  assert.throws(()=>validateReservedHeads(["Plot","plot"]));
  assert.throws(()=>readCommandHistory('{"grammar":"math3d","version":1,"cells":[],"handler":"Run"}'));
});
import {commandRegistry,planCommand,suggestCommands,validateCommandRegistry} from "../../../packages/core/src/languageRegistry";
it("L03 plans the same D signature shown by completion and rejects forged or ambiguous entries",()=>{
  const entry=commandRegistry.find(d=>d.head==="D")!;
  assert.ok(suggestCommands("d").includes(entry));
  assert.equal(planCommand("D",2).operation,"math.symbolic.differentiate");
  assert.deepEqual(planCommand("D",2).defaults,{});
  assert.throws(()=>planCommand("D",1),/LANG002/);
  assert.throws(()=>planCommand("D",2,["Unknown"]),/LANG003/);
  assert.throws(()=>planCommand("d",2),/LANG001/);
  assert.throws(()=>planCommand("NotebookPut",1),/LANG004/);
  for(const rows of [[entry,entry],[{...entry,fixtures:["WL999"]}],[{...entry,handler:"source"}],[{...entry,code:"run"}]])
    assert.throws(()=>validateCommandRegistry(rows as typeof commandRegistry));
});
import {createNativeCommandSession,runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {prepareNativeCurve} from "../../../packages/core/src/nativeGraphCommands";
function value(r:ReturnType<typeof runNativeCommand>){
  if(!r||typeof r!=="object"||!("kind" in r)||r.kind!=="Symbolic")throw Error("Expected symbolic result.");
  return r;
}
it("N61 isolates sessions, holds function parameters and rolls back a failed batch",()=>{
  const a=createNativeCommandSession(),b=createNativeCommandSession();
  a.run("a=3; f[x_] := a*x^2 + 1");
  assert.equal(value(a.run("f[2]")).text,"13");
  assert.equal(value(a.run("x^2 /. x -> 3")).text,"9");
  assert.throws(()=>a.run("a=10; Run[1]"));
  assert.equal(value(a.run("a")).text,"3");
  assert.equal(value(b.run("a")).text,"a");
  a.run("a=4");
  const p=a.run("Plot[f[x],{x,-5,5}]");
  if(!p||typeof p!=="object"||!("layers" in p)||!("expressions" in p.layers[0]))throw Error("Expected plot");
  assert.equal(prepareNativeCurve(p.layers[0]).probe(2).point![1],17);
  assert.throws(()=>a.run("f[x_] := f[x]"));
  assert.throws(()=>a.run("Sin=3"));
  assert.equal(value(a.run("Clear[a]; a")).text,"a");
  a.clear();assert.deepEqual(a.names(),[]);
});
it("N62 differentiates delayed definitions and simplifies without erasing unproved domains",()=>{
  const s=createNativeCommandSession();
  s.run("a=3; f[x_] := a x^2 + Sin[x]");
  assert.match(value(s.run("D[f[x],x]")).text,/Cos\[x\]/);
  assert.equal(value(s.run("D[Sin[x],x]")).text,"Cos[x]");
  assert.equal(value(s.run("D[x^4,{x,2}]")).text,"12*x^2");
  assert.equal(value(s.run("Simplify[Sin[x]^2+Cos[x]^2]")).text,"1");
  assert.equal(value(s.run("Simplify[Sqrt[x^2],x>0]")).text,"x");
  assert.notEqual(value(s.run("Simplify[Sqrt[x^2]]")).text,"x");
  assert.throws(()=>s.run("D[x,{x,5}]"));
});
it("N63 preserves exact coefficients, multiplicities and solution domains",()=>{
  const text=(s:string)=>value(runNativeCommand(s)).text;
  assert.equal(text("Expand[(x+1)^5]"),"x^5+5*x^4+10*x^3+10*x^2+5*x+1");
  assert.match(text("Factor[x^4-1]"),/x\^2\+1/);
  assert.match(text("Factor[(x-1)^2]"),/\(x-1\)\^2/);
  assert.equal(text("Solve[x^2-5 x+6==0,x]"),"{{x -> 2}, {x -> 3}}");
  assert.equal(text("Solve[x^2+1==0,x,Reals]"),"{}");
  assert.equal(text("Solve[2 x==1,x]"),"{{x -> 1/2}}");
  assert.throws(()=>text("Solve[Sin[x]==1,x]"));
  assert.throws(()=>text("Expand[(x+1)^999]"));
});
import {nativeMatrixExamples} from "../../../packages/core/src/nativeCommands";
it("preserves dotted matrix chains, symbolic calls and explicit assignment heads",()=>{
  const s=createNativeCommandSession();
  for(const source of nativeMatrixExamples)assert.deepEqual(s.run(source),runNativeCommand(source));
  assert.equal(value(s.run("Sin[x]")).text,"Sin[x]");
  assert.equal(value(s.run("Set[a,3]")).text,"3");
  assert.equal(value(s.run("ReplaceAll[x^2,Rule[x,3]]")).text,"9");
});
import {evaluateCommandControl} from "../../../packages/core/src/nativeSymbolic";
it("holds an initialized scalar control independently of session assignments",()=>{
  const s=createNativeCommandSession();
  s.run("a=9");
  const v=value(s.run("Manipulate[a^2,{{a,2},1,4,1}]"));
  assert.equal(v.text,"4");assert.equal(evaluateCommandControl(v,4),16);
  assert.throws(()=>evaluateCommandControl(v,1.5));
  assert.equal(value(s.run("a")).text,"9");
  assert.equal(value(s.run("Rational[2,4]")).text,"1/2");
  assert.equal(value(s.run("x->2")).text,"x -> 2");
  assert.throws(()=>s.run("Plot[x,{x,0,1},Color->Red]"),/LANG003/);
  const point=s.run("Point[{1,2}]"),wrapped=s.run("Graphics[Point[{1,2}]]");
  assert.ok(point&&typeof point==="object"&&"layers" in point);
  assert.ok(wrapped&&typeof wrapped==="object"&&"layers" in wrapped);
  assert.deepEqual(point.layers,wrapped.layers);
  assert.equal(value(runNativeCommand("Manipulate[a^2,{{a,2},1,4,1}]")).text,"4");
});
