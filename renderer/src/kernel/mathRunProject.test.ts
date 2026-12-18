import {it,expect} from "vitest";
import {defaults,executeMath,local} from "./mathRuntime";
import {parseOperation} from "./mathProviders";
import {createMathRunRecord} from "./mathRunRecord";
import {exportMathRunProject as save,openMathRunProject as open} from "./mathRunProject";
const request=parseOperation("x^2-1","differentiate","real");
it("reopens all three linked resources offline and diagnoses missing, duplicate and changed bytes",async()=>{
  const record=createMathRunRecord(await executeMath(request,defaults,local,undefined,new AbortController().signal));
  const raw=save(record),p=JSON.parse(raw);
  expect(open(raw)).toEqual({kind:"run",record});
  expect(p.resources).toHaveLength(3);
  const [first,...rest]=p.resources;
  const withResources=(resources:unknown[])=>open(JSON.stringify({...p,resources}));
  expect(()=>withResources(rest)).toThrow(/Missing math resource/);
  expect(()=>withResources([first,first,...rest])).toThrow(/Duplicate math resource/);
  expect(()=>withResources([{...first,data:"AAAA"+first.data.slice(4)},...rest])).toThrow(/checksum/);
});
it("migrates the old CLI request to a definition without claiming a run",()=>{
  expect(open(JSON.stringify({request,policy:defaults})).kind).toBe("definition");
  expect(()=>open(JSON.stringify({request,policy:{}}))).toThrow();
});
