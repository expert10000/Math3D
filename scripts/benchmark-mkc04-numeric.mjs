import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const require = createRequire(import.meta.url);
const esbuild = require("../renderer/node_modules/esbuild");
const directory = await mkdtemp(join(tmpdir(), "math3d-mkc04-"));
try {
  const bundle = join(directory, "core.cjs");
  const root = resolve(import.meta.dirname, "..");
  await esbuild.build({ stdin: { contents: [
    'export * from "./packages/core/src/mathematicalNumericLinearAlgebra";',
    'export * from "./packages/core/src/mathematicalInterpolation";',
  ].join("\n"), loader: "ts", resolveDir: root }, outfile: bundle, bundle: true, platform: "node", format: "cjs", logLevel: "silent" });
  const c = require(bundle);
  let seed = 0x4d4b4334;
  const random = () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32-.5; };
  const n=24,m=48,rounds=9;
  const a=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>random()+(i===j?n:0)));
  const fit=Array.from({length:m},()=>Array.from({length:n},random));
  const truth=Array.from({length:n},(_,i)=>Math.sin(i+1));
  const b=c.multiplyNumericMatrixVector(a,truth),rhs=c.multiplyNumericMatrixVector(fit,truth);
  const eigen=Array.from({length:n},()=>Array(n).fill(0));
  for(let i=0;i<n;i++)for(let j=i;j<n;j++)eigen[i][j]=eigen[j][i]=random()+(i===j?i:0);
  const knots=Array.from({length:1001},(_,i)=>({x:i/100,y:Math.sin(i/100)}));
  const cases=[
    ["LU 24x24",()=>c.solveNumericLinearSystem(a,b),r=>r.residual.relativeResidual],
    ["QR 48x24",()=>c.solveNumericLeastSquares(fit,rhs),r=>r.residual.relativeResidual],
    ["Symmetric eigen 24x24",()=>c.symmetricNumericEigenpairs(eigen),r=>Math.max(...r.eigenpairs.map(p=>p.relativeResidual))],
    ["Natural cubic 1001 knots",()=>c.createMathematicalInterpolation(knots,{method:"cubic",boundary:{kind:"natural"}}),r=>r.interpolant.maximumKnotResidual],
  ];
  const results=cases.map(([label,run,residual])=>{
    const measure=()=>{const start=performance.now(),r=run(),elapsed=performance.now()-start;if(r.status!=="value")throw Error(label+": "+JSON.stringify(r));const error=residual(r);if(typeof error!=="number"||!Number.isFinite(error)||error>1e-10)throw Error(label+" residual failure");return {elapsed,error,work:r.work??null};};
    measure();measure();
    const samples=Array.from({length:rounds},measure);
    return {fixture:label,rounds,medianMs:samples.map(s=>s.elapsed).sort((a,b)=>a-b)[Math.floor(rounds/2)],maxResidual:Math.max(...samples.map(s=>s.error)),work:samples[0].work};
  });
  process.stdout.write(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,seed:"0x4d4b4334",precision:"binary64",note:"Warm fixture timing; no general performance guarantee.",results},null,2)+"\n");
} finally { await rm(directory,{recursive:true,force:true}); }
