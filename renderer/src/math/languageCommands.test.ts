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
