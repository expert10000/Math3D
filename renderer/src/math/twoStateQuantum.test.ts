import {it} from "vitest";
import assert from "node:assert/strict";
import {pauliXStudy,readTwoState,twoStateSpectrum} from "../../../packages/core/src/twoStateQuantum";
it("validates Hermiticity, normalization, units, basis and time budget",()=>{
  const x=pauliXStudy();
  assert.deepEqual(twoStateSpectrum(x).energies,[-1,1]);
  for(const patch of [{matrix:[[[0,0],[0,1]],[[0,1],[0,0]]]},{initial:[[1,0],[0,1]]},{basis:["1","0"]},
    {units:"J"},{hbar:2},{times:[0,1,1]},{times:[0,33]},{times:[0,NaN]},{extra:1}]){
    assert.throws(()=>readTwoState({...x,...patch}));
  }
  x.matrix=[[[2,0],[0,-3]],[[0,3],[2,0]]];
  assert.deepEqual(twoStateSpectrum(x).energies,[-1,5]);
});
