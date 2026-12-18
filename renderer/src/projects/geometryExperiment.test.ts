import {it} from "vitest";
import assert from "node:assert/strict";
import {replayExperiment,saveExperiment,torusControl} from "./geometryExperiment";
it("replays signed torus curvature, area, volume and topology after changing R",()=>{
  const first=torusControl(3,1),raw=saveExperiment(first);
  assert.ok(Object.values(first.data.checks).every(Boolean));
  assert.notEqual(torusControl(4,1).data.volume,first.data.volume);
  assert.deepEqual(replayExperiment(raw).data,first.data);
});
import {movingSection} from "./geometryExperiment";
it("reopens the circle, point and empty intersection at a common height",()=>{
  for(const [c,kind,radius] of [[1,"circle",2],[5,"point",0],[6,"empty",null]] as const){
    const r=replayExperiment(saveExperiment(movingSection(c))).data;
    assert.ok(r.kind==="section");
    assert.equal(r.section,kind);assert.equal(r.radius,radius);
    for(const [x,y,z] of r.contour)assert.ok(z===c&&Math.abs(z+x*x+y*y-5)<1e-10);
  }
});
it("binds the selected XY sample to an immutable world position through replay",()=>{
  const r=movingSection(1,32),s=replayExperiment(saveExperiment(r)).data;
  assert.ok(s.kind==="section");assert.deepEqual(s.probe,r.data.probe);
  assert.ok(Math.abs(s.probe!.world[1]-2)<1e-12);
  assert.throws(()=>movingSection(6,32));assert.equal(movingSection(6).data.probe,null);
});
