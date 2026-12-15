import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const require=createRequire(import.meta.url), esbuild=require("../renderer/node_modules/esbuild");
const directory=await mkdtemp(join(tmpdir(),"math3d-mkc05-"));
try {
  const bundle=join(directory,"core.cjs"),root=resolve(import.meta.dirname,"..");
  await esbuild.build({stdin:{contents:[
    'export * from "./packages/core/src/mathematicalNumericEvaluator";',
    'export { parseMathematicalExpression } from "./packages/core/src/mathematicalParser";'
  ].join("\n"),loader:"ts",resolveDir:root},outfile:bundle,bundle:true,platform:"node",format:"cjs",logLevel:"silent"});
  const c=require(bundle);
  const a=c.parseMathematicalExpression("x^2*y+sin(x*y)",[{id:"x",name:"x"},{id:"y",name:"y"}]);
  if(!a.ok)throw Error("Fixture parse failed.");
  const p=c.compileMathematicalNumericExpression(a.ast);
  let seed=0x4d4b4335; const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32*4-2;};
  const points=Array.from({length:512},()=>({x:random(),y:random()})),rounds=7;
  const measure=fn=>{
    let gradientError=0,hessianError=0,work=0,primalSamples=0;
    const start=performance.now();
    for(const {x,y} of points){
      const r=fn({x,y});const s=Math.sin(x*y),q=Math.cos(x*y);
      const g=[2*x*y+y*q,x*x+x*q],h=[[2*y-y*y*s,2*x+q-x*y*s],[2*x+q-x*y*s,-x*x*s]];
      gradientError=Math.max(gradientError,...r.gradient.map((v,i)=>Math.abs(v-g[i])));
      hessianError=Math.max(hessianError,...r.hessian.flatMap((row,i)=>row.map((v,j)=>Math.abs(v-h[i][j]))));
      work+=r.work??0;primalSamples+=r.evaluations??0;
    }
    return {elapsedMs:performance.now()-start,gradientError,hessianError,work,primalSamples};
  };
  const cases=[
    ["forward-dual-order-2",b=>{const r=p.differentiate(b,["x","y"],{order:2});if(r.status!=="value")throw Error(JSON.stringify(r));return r;},1e-10],
    ["centered-finite-difference-diagnostic (includes AD)",b=>{const r=c.verifyMathematicalNumericDerivative(p,b,["x","y"],{order:2});if(r.status!=="compared")throw Error(JSON.stringify(r));return r;},1e-5],
  ];
  const results=cases.map(([method,run,threshold])=>{
    measure(run);const samples=Array.from({length:rounds},()=>measure(run));
    const maxGradientError=Math.max(...samples.map(s=>s.gradientError)),maxHessianError=Math.max(...samples.map(s=>s.hessianError));
    if(maxGradientError>threshold||maxHessianError>threshold)throw Error(method+" accuracy threshold");
    return {method,points:points.length,rounds,medianMs:samples.map(s=>s.elapsedMs).sort((a,b)=>a-b)[Math.floor(rounds/2)],
      maxGradientError,maxHessianError,work:samples[0].work,primalSamples:samples[0].primalSamples};
  });
  process.stdout.write(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,seed:"0x4d4b4335",
    note:"Warm local fixture. Finite-difference diagnostic includes AD, so timings are not an isolated-method speedup comparison.",results},null,2)+"\n");
} finally { await rm(directory,{recursive:true,force:true}); }
