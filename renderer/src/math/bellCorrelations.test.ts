import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {pairMoments} from "../../../packages/core/src/pairTomography";
import {chsh,measurePair,noisyPair,optimalCHSH,pairEntanglement} from "../../../packages/core/src/bellCorrelations";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-10,x+" vs "+y);
const q=Math.SQRT1_2,x=[1,0,0],y=[0,1,0],z=[0,0,1];
const singlet=densityFromState([0,q,-q,0]).matrix;
const phased=densityFromState([q,0,0,[0,-q]]).matrix;
const product=densityFromState([0,1,0,0]).matrix;
it("resolves arbitrary directions, complex Y signs, joint probabilities and asymmetric marginals",()=>{
  near(pairMoments(phased).tensor[0][1],-1);
  near(measurePair(phased,x,y).correlation,-1);
  const t=measurePair(singlet,[1e308,1e308,0],[1e-300,0,0]);
  near(t.correlation,-q);
  near(t.probabilities[1],(1+q)/4);
  near(t.probabilities.reduce((s,p)=>s+p),1);
  near(measurePair(product,z,z).probabilities[1],1);
  for(const a of [[],[1,2],[0,0,0],[NaN,1,0],[0,1,Infinity]])assert.throws(()=>measurePair(product,a,z));
  assert.throws(()=>pairMoments([[1,0],[0,0]]));
});
it("attains the bound with four normalized settings including degenerate spectra",()=>{
  const fixed=chsh(singlet,[x,z,[1,0,1],[1,0,-1]]);
  near(fixed.value,-2*Math.SQRT2);
  assert.ok(fixed.violates);
  for(const [rho,expected] of [[phased,2*Math.SQRT2],[product,2],[noisyPair(product,1),0],
    [densityFromState([.6,0,0,.8]).matrix,2*Math.hypot(1,.96)]] as const){
    const opt=optimalCHSH(rho);
    near(opt.maximum,expected);
    opt.settings.forEach(d=>near(Math.hypot(...d),1));
    near(chsh(rho,opt.settings).value,expected);
  }
});
it("distinguishes entanglement from optimal violation along global white noise",()=>{
  const pure=pairEntanglement(phased);
  near(pure.concurrence,1);near(pure.negativity,.5);
  near(pure.chshLimit,1-q);near(pure.entanglementLimit,2/3);
  for(const p of [0,1-q,.5,2/3,.9,1]){
    const rho=noisyPair(phased,p),study=pairEntanglement(rho);
    near(study.concurrence,Math.max(0,1-1.5*p));
    assert.equal(study.entangled,p<2/3);
    assert.equal(optimalCHSH(rho).violates,p<1-q);
  }
  near(pairEntanglement(product).concurrence,0);
  near(pairEntanglement(densityFromState([.6,0,0,[0,.8]]).matrix).concurrence,.96);
  for(const p of [-.01,NaN,1.1])assert.throws(()=>noisyPair(product,p));
});
