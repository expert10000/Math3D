import {it} from "vitest";
import assert from "node:assert/strict";
import {nativeReference,compareReference,referenceTolerance} from "./wolframSpectral";

it("compares the full XX propagator and rejects a phase error even at unchanged probabilities",()=>{
  const data=nativeReference("spectral");
  for(const [k,t] of data.grid.entries()){
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const index=k*32+i*8+j*2;
      assert.ok(Math.abs(data.series.operators[index]-(i===j?Math.cos(t):0))<1e-13);
      assert.ok(Math.abs(data.series.operators[index+1]+(i+j===3?Math.sin(t):0))<1e-13);
    }
  }
  assert.equal(compareReference("spectral",data).count,224);
  assert.ok(compareReference("spectral",data).passes);
  data.series.amplitudes[23]*=-1;
  const result=compareReference("spectral",data);
  assert.equal(result.passes,false);
  assert.equal(result.groups.find(g=>g.field==="amplitudes")?.worst.index,23);
});
it("validates basis, time grid, finite values, shape and tolerance",()=>{
  const data=nativeReference("spectral");
  for(const patch of [{digits:20},{basis:data.basis.slice().reverse()},{grid:[0]},{fixture:"X"},{series:{}}])
    assert.throws(()=>compareReference("spectral",{...data,...patch}));
  data.series.operators[1]=referenceTolerance;
  assert.ok(compareReference("spectral",data).passes);
  data.series.operators[1]=referenceTolerance*1.001;
  assert.equal(compareReference("spectral",data).passes,false);
  data.series.operators[1]=NaN;
  assert.throws(()=>compareReference("spectral",data));
});

it("checks mixed-state spectra and detects a subsystem swap in the asymmetric probe",()=>{
  const data=nativeReference("density");
  for(const [i,p] of data.grid.entries()){
    assert.ok(Math.abs(data.series.negativity[i]-Math.max(0,.5-.75*p))<1e-12);
    assert.ok(Math.abs(data.series.purity[i]-(1-1.5*p+.75*p*p))<1e-12);
  }
  assert.equal(compareReference("density",data).count,336);
  const {reducedA,reducedB}=data.series;
  data.series.reducedA=reducedB;
  data.series.reducedB=reducedA;
  assert.equal(compareReference("density",data).passes,false);
  assert.throws(()=>compareReference("spectral",data));
});
