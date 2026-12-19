import {it} from "vitest";
import assert from "node:assert/strict";
import {hermitianSpectrum} from "../../../packages/core/src/spectralDynamics";
const near=(x:number,y:number,limit=1e-11)=>assert.ok(Math.abs(x-y)<limit,x+" vs "+y);
const h=[[0,[0,-1],0],[[0,1],0,1],[0,1,0]];
it("resolves real, complex and repeated Hermitian eigenspaces",()=>{
  const r=hermitianSpectrum(h);
  r.values.forEach((v,i)=>near(v,(i-1)*Math.SQRT2));
  assert.ok(r.residual<1e-13&&r.orthogonality<1e-13);
  for(const s of [1,1e-90,1e90]){
    const a=hermitianSpectrum([[2*s,s,0],[s,2*s,0],[0,0,s]]);
    a.values.forEach((v,i)=>near(v/s,[1,1,3][i]));
  }
  assert.deepEqual(hermitianSpectrum([[0]]).values,[0]);
});
it("handles the dimension limit and rejects malformed or non-Hermitian inputs",()=>{
  const a=Array.from({length:16},(_,i)=>Array.from({length:16},(_,j)=>[Math.cos(i+j),Math.sin(i-j)]));
  assert.ok(hermitianSpectrum(a).residual<1e-12);
  for(const x of [[],[[1],[2]],[[1,1],[0,1]],[[[1,2]]],[[NaN]],Array(17).fill(Array(17).fill(0))])
    assert.throws(()=>hermitianSpectrum(x));
});

import {complexMatrixExponential,spectralExponential} from "../../../packages/core/src/spectralDynamics";
it("exponentiates a Jordan block, Pauli X and imaginary couplings using distinct algorithms",()=>{
  const jordan=complexMatrixExponential([[1,2],[0,1]]).matrix;
  near(jordan[0][1][0],2*Math.E);
  const a=spectralExponential([[0,1],[1,0]],Math.PI/2,true);
  near(a.matrix[0][1][1],-1);near(a.unitarity!,0);
  near(spectralExponential(h,-3).relativeError,0);
  near(spectralExponential(h,0).matrix[1][1][0],1);
  assert.throws(()=>complexMatrixExponential([[100]]));
  assert.throws(()=>spectralExponential([[0]],NaN));
});

import {evolveSpectralState} from "../../../packages/core/src/spectralDynamics";
it("transfers population along a three-site chain, retaining phase and energy",()=>{
  const result=evolveSpectralState(h,[1,0,0],Math.PI/Math.SQRT2,65);
  near(result.samples[64].probabilities[2],1);
  near(result.samples[32].probabilities[1],.5);
  near(result.samples[64].state[2][1],-1);
  near(result.endpointError,0);near(result.normDrift,0);near(result.energyDrift,0);
  for(const initial of [[1,1,1],[0,0],[1,null,0]])assert.throws(()=>evolveSpectralState(h,initial,1));
  assert.throws(()=>evolveSpectralState(h,[1,0,0],1,514));
  assert.throws(()=>evolveSpectralState(h,[1,0,0],-1));
  near(evolveSpectralState([[1]],[[0,1]],Math.PI/2,2).samples[1].state[0][0],1);
});

it("accepts the generator bound exactly for a complete graph and rejects values above it",()=>{
  const graph=Array.from({length:10},(_,i)=>Array.from({length:10},(_,j)=>Number(i!==j)));
  const t=64/9;
  const u=spectralExponential(graph,t,true);
  near(u.matrix[0][1][0],(Math.cos(9*t)-Math.cos(t))/10);
  near(u.matrix[0][1][1],(-Math.sin(9*t)-Math.sin(t))/10);
  assert.throws(()=>spectralExponential(graph,t+1e-10,true),/row sum/);
});
