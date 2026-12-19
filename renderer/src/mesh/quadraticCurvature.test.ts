import {it} from "vitest";
import assert from "node:assert/strict";
import {meshReferenceFixture} from "./meshReportVerification";
import {catenoidReference} from "./meshCurvatureNumericalReference";
import {compareVertexCurvature} from "./quadraticCurvature";
it("pairs independent K and H estimates and retains failed neighbourhoods",()=>{
  const sphere=compareVertexCurvature(meshReferenceFixture("sphere",2),[0,1,32],"m");
  assert.equal(sphere.common,3);
  assert.ok(sphere.rows.every(r=>Math.abs(r.fit!.H-1)<.06&&Math.abs(r.fit!.K-1)<.1));
  const torus=compareVertexCurvature(meshReferenceFixture("torus",2),[0,16*64],"m");
  assert.equal(torus.common,2);
  assert.ok(torus.rows[0].fit!.K>0&&torus.rows[1].fit!.K<0);
  const c=compareVertexCurvature(catenoidReference(32,16).mesh,[0,256],"m");
  assert.equal(c.common,1);assert.equal(c.rows[0].reason,"open boundary");
  assert.ok(Math.abs(c.rows[1].fit!.K+1)<.08&&Math.abs(c.rows[1].fit!.H)<.04);
});
