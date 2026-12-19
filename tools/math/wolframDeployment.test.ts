import {it} from "vitest";
import assert from "node:assert/strict";
import {admitWolfram,wolframDeploymentAllowed,wolframDispatchHistory} from "../../src/main/wolfram/dispatch";

const policy={provider:"wolfram",offline:false,openSource:false,verify:false,fallback:false};
it("allows only an explicitly unpackaged development host",()=>{
  assert.equal(wolframDeploymentAllowed("source-development",false),true);
  assert.equal(wolframDeploymentAllowed("source-development",true),false);
  for(const channel of ["installed-local","bundled","hosted"] as const){
    for(const packaged of [true,false])assert.equal(wolframDeploymentAllowed(channel,packaged),false);
  }
  assert.equal(wolframDeploymentAllowed("source-development",undefined as unknown as boolean),false);
});
it("denies every packaged route before allocating work, even with client-supplied activation flags",()=>{
  const before=wolframDispatchHistory();
  for(const route of ["torus","portable","qualification"] as const){
    const untrusted={...policy,activated:true,allowed:true,packaged:false,channel:"source-development"};
    assert.throws(()=>admitWolfram(42,"no",route,"probe",untrusted,true),/WL_DENIED/);
    assert.throws(()=>admitWolfram(42,"no",route,"probe",{...policy,offline:true},false),/WL_DENIED/);
  }
  assert.deepEqual(wolframDispatchHistory(),before);
  const admit=admitWolfram(42,"ok","qualification","probe",policy,false);
  admit.close();
  assert.equal(wolframDispatchHistory().at(-1)?.state,"closed");
});
