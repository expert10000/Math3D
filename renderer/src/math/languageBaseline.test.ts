import {it} from "vitest";
import assert from "node:assert/strict";
import {languageCatalog} from "../../../packages/core/src/languageCatalog";
import {parseSceneScript} from "../geometry/scripting/sceneScriptParser";
import {parseJourney} from "../kernel/mathJourney";
it("L01 keeps the supplied 80 heads and all 89 proposals distinct from execution evidence",()=>{
  assert.equal(new Set(languageCatalog.map(x=>x.head)).size,80);
  assert.deepEqual(languageCatalog.map(x=>x.id),Array.from({length:89},(_,i)=>"WL"+String(i+1).padStart(3,"0")));
  assert.ok(languageCatalog.every(x=>x.status==="proposed"));
});
it("L01 freezes Scene Script and Journey as separate grammars",()=>{
  const text="add box as box1 x=1 y=2 z=3 color=#ff0000\nset box1 width=4 opacity=0.5\nhide box1\nshow box1\nselect box1";
  const legacy=parseSceneScript(text);
  assert.deepEqual(legacy.diagnostics,[]);
  assert.deepEqual(legacy.commands.map(c=>c.kind),["add","set","setVisibility","setVisibility","select"]);
  assert.throws(()=>parseJourney(text));
  const journey=parseJourney("let f = x^3 - 3*x + 1\nd = differentiate f\nresult = show d");
  assert.deepEqual(journey.steps.map(s=>s.op),["let","differentiate","show"]);
});
