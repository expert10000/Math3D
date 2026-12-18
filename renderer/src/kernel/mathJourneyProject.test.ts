import {it} from "vitest";
import assert from "node:assert/strict";
import {examples,parseJourney,runJourney} from "./mathJourney";
import {journeyProject,readJourneyProject} from "./mathJourneyProject";
it("reopens a resource-backed Surface and Mesh and verifies their relationship",{timeout:30000},async()=>{
  const a=await runJourney(parseJourney(examples.torus));
  const raw=journeyProject(a,0,"H");
  const b=readJourneyProject(raw);
  assert.equal(b.field,"H");
  assert.deepEqual(b.manifest,a.manifest);
  const changed=JSON.parse(raw);
  changed.resources[0].data="bad";
  assert.throws(()=>readJourneyProject(JSON.stringify(changed)));
  (a.records[0].value as {studyHash:string}).studyHash="bad";
  assert.throws(()=>journeyProject(a,0,"K"));
});
