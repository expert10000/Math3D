import {it} from "vitest";
import assert from "node:assert/strict";
import {clearStudies,readStudyEntries,recordStudy,studySnapshot,subscribeStudies} from "./studyHistory";
it("bounds session history, rejects modified summaries and clears only recent calculations",()=>{
  clearStudies();
  let changes=0;const stop=subscribeStudies(()=>{changes++;});
  for(let i=0;i<53;i++)recordStudy("ODE",{i},i);
  stop();assert.equal(changes,53);
  const snapshot=studySnapshot();
  assert.equal(snapshot.length,50);
  assert.deepEqual(readStudyEntries(JSON.stringify(snapshot)),snapshot);
  assert.deepEqual(readStudyEntries(JSON.stringify([{...snapshot[0],status:"changed"}])),[]);
  assert.deepEqual(readStudyEntries("malformed"),[]);
  clearStudies();assert.equal(studySnapshot().length,0);
});
