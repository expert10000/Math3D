import {it,expect} from "vitest";
import {admitWolfram,wolframDispatchHistory} from "../../../src/main/wolfram/dispatch";
import {defaults} from "./mathRuntime";

it("denies missing, offline, pinned-away and packaged requests on both hosts",()=>{
  const online={...defaults,offline:false};
  for(const route of ["torus","portable"] as const){
    const submit=(policy:unknown,packaged=false)=>admitWolfram(42,"fixture",route,"probe",policy,packaged);
    for(const bad of [undefined,defaults,{...online,openSource:true},{...online,provider:"native"}])
      expect(()=>submit(bad)).toThrow(/WL_DENIED/);
    expect(()=>submit(online,true)).toThrow(/WL_DENIED/);
    const token=submit(online);
    try{
      expect(()=>submit(online)).toThrow(/WL_BUSY/);
      expect(wolframDispatchHistory().at(-1)).toMatchObject({owner:42,route,mode:"Auto",capability:"probe",
        state:"running",timeoutMs:route==="torus"?16000:30000,maxOutputBytes:route==="torus"?98304:65536});
    }finally{token.close();}
    expect(wolframDispatchHistory().at(-1)?.state).toBe("closed");
  }
});
