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
