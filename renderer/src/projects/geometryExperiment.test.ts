import {it} from "vitest";
import assert from "node:assert/strict";
import {replayExperiment,saveExperiment,torusControl} from "./geometryExperiment";
it("replays signed torus curvature, area, volume and topology after changing R",()=>{
  const first=torusControl(3,1),raw=saveExperiment(first);
  assert.ok(Object.values(first.data.checks).every(Boolean));
  assert.notEqual(torusControl(4,1).data.volume,first.data.volume);
  assert.deepEqual(replayExperiment(raw).data,first.data);
});
