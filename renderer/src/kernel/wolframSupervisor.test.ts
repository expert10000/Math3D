import {it,expect} from "vitest";
import {superviseLocalProcess, wolframEnvironment} from "../../../src/main/wolfram/localProcess";

const run=(code:string,signal=new AbortController().signal,timeout=5000,limit=4096)=>
  superviseLocalProcess(process.execPath,process.cwd(),["-e",code],timeout,signal,limit);
it("cancels just one child, keeps a concurrent child alive and starts a fresh job",async()=>{
  const controller=new AbortController();
  const target=run("globalThis.secret=27; setInterval(()=>{},1000)",controller.signal);
  const other=run("setTimeout(()=>console.log('other'),200)");
  controller.abort();
  expect(await target).toMatchObject({ok:false,code:"WL_CANCELLED"});
  expect(await other).toMatchObject({ok:true,stdout:"other\n"});
  expect(await run("console.log(typeof globalThis.secret)")).toMatchObject({ok:true,stdout:"undefined\n"});
  expect(await run("process.exit(1)",controller.signal)).toMatchObject({code:"WL_CANCELLED"});
},15000);
it("bounds streams, deadlines and diagnostics without treating kernelPath data as a failure",async()=>{
  expect(await run("setInterval(()=>{},1000)",undefined,50)).toMatchObject({code:"WL_TIMEOUT"});
  expect(await run("console.error('x'.repeat(5000))")).toMatchObject({code:"WL_OUTPUT_LIMIT"});
  expect(await run("console.error('license unavailable');process.exit(2)")).toMatchObject({code:"WL_LICENSE"});
  expect(await run("console.log('MATH3D_D02 '+JSON.stringify({kernelPath:'test'}))")).toMatchObject({ok:true});
  expect(wolframEnvironment(process.execPath).fingerprint).toMatch(/^[a-f0-9]{64}$/);
},15000);
