import {it,expect} from "vitest";
import {defaults,executeMath,local} from "./mathRuntime";
import {parseOperation} from "./mathProviders";
import {createMathRunRecord as save,readMathRunRecord as read,mathReuseHash as identity} from "./mathRunRecord";
const input=parseOperation("x^2-1","differentiate","real");
it("keeps semantic identity separate from timing, display and content integrity",async()=>{
  const run=await executeMath(input,defaults,local,undefined,new AbortController().signal);
  const stage={order:["x","y"],units:{x:"m"},assumptions:["x > 0"]};
  const data=save(run,stage), copy=read(JSON.parse(JSON.stringify(data)));
  expect(copy).toEqual(data);
  expect(identity(run,{...stage,colour:"red"})).toBe(data.reuseHash);
  for(const change of [{units:{x:"cm"}},{order:["y","x"]},{assumptions:[]}])
    expect(identity(run,{...stage,...change})).not.toBe(data.reuseHash);
  copy.run.elapsedMs++;
  expect(identity(copy.run,stage)).toBe(data.reuseHash);
  expect(()=>read(copy)).toThrow(/integrity/);
  copy.run.primary.output.value=["0","3"];
  expect(()=>read(copy)).toThrow(/evidence/);
});
it("binds both the busy attempts and the independent checker",async()=>{
  const runtime={available:true,version:"fixture"};
  const run=await executeMath(input,{...defaults,provider:"sage",fallback:true,verify:true},
    {...local,sage:runtime,python:runtime},{probe:async()=>runtime,cancel:async()=>{},
      run:async p=>p==="sage"?"math3d-worker-busy":["0","2"]},new AbortController().signal);
  expect(read(save(run)).run.primary.attempts).toHaveLength(3);
  expect(read(save(run)).run.comparison?.evidence.check.status).toBe("proven");
});
