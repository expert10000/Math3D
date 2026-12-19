import {it} from "vitest";
import assert from "node:assert/strict";
import {nativeReference,compareReference,referenceTolerance,readReferenceFile} from "./wolframSpectral";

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

it("replays raw values independently of saved status and enforces the experiment and file budget",()=>{
  const wire=nativeReference("density");
  const receipt={schemaVersion:1,scope:"local-development",name:"density",commit:"a".repeat(40),
    runId:"d66493f3-d5c7-41e0-a8af-6a145304a4c1",result:{wire,passes:false}};
  assert.ok(readReferenceFile("density",JSON.stringify(receipt)).result.passes);
  receipt.result.passes=true;wire.series.negativity[0]=0;
  assert.equal(readReferenceFile("density",JSON.stringify(receipt)).result.passes,false);
  assert.throws(()=>readReferenceFile("spectral",JSON.stringify(receipt)));
  assert.throws(()=>readReferenceFile("density"," ".repeat(512001)));
});

it("D-26 distinguishes the relaxation target, checks physical projection and rejects a bad fit",()=>{
  const data=nativeReference("channels"),s=data.series;
  assert.equal(compareReference("channels",data).count,828);
  // Complete damping of B populates |10>, while Choi damps A and populates |01>.
  assert.ok(Math.abs(s.channel[5*32+20]-.5)<1e-12);
  assert.ok(Math.abs(s.choi[5*32+10]-.5)<1e-12);
  assert.ok(Math.abs(s.single[8]-(1+1/Math.sqrt(3))/2)<1e-12);
  assert.ok(Math.abs(s.fitted[32]-1/3)<1e-12);
  s.fitted=s.inversion;
  assert.equal(compareReference("channels",data).passes,false);
});
it("D-27 replays every sign and checks the boundary, saturation and complex control",()=>{
  const wire=nativeReference("bell"),s=wire.series;
  assert.equal(compareReference("bell",wire).count,264);
  assert.ok(Math.abs(s.signed[1]-2)<1e-12);
  assert.ok(Math.abs(s.concurrence[6]-.96)<1e-12);
  assert.ok(s.attained.every((v,i)=>Math.abs(v-s.command[i])<1e-12));
  assert.ok(Math.abs(s.limits[1]-2/3)<1e-12);
  const receipt={schemaVersion:1,scope:"local-development",name:"bell",commit:"a".repeat(40),
    runId:"d66493f3-d5c7-41e0-a8af-6a145304a4c1",result:{wire,passes:true}};
  assert.ok(readReferenceFile("bell",JSON.stringify(receipt)).result.passes);
  s.joint[0]=s.joint[1];
  assert.equal(readReferenceFile("bell",JSON.stringify(receipt)).result.passes,false);
  assert.throws(()=>compareReference("channels",wire));
});

it("D-28 compares circuit phase and numeric command components independently",()=>{
  const wire=nativeReference("gates");
  assert.equal(compareReference("gates",wire).count,158);
  assert.ok(Math.abs(wire.series.stages[3*32+7]+.5)<1e-12);
  assert.ok(Math.abs(wire.series.fidelity[3]-.36)<1e-12);
  assert.equal(wire.series.commands[2],-2);
  wire.series.commands[2]=2;
  const result=compareReference("gates",wire);
  assert.equal(result.passes,false);
  assert.equal(result.groups.find(g=>!g.passes)?.field,"commands");
});
it("D-29 compares all subnormalized branches and rejects changed or cross-experiment evidence",()=>{
  const wire=nativeReference("teleportation");
  assert.equal(compareReference("teleportation",wire).count,1127);
  for(const [i,p] of wire.grid.entries()){
    assert.ok(Math.abs(wire.series.mean[i]-(1-p/2))<1e-12);
    assert.ok(Math.abs(wire.series.command[i]-wire.series.mean[i])<1e-12);
  }
  assert.equal(wire.series.outcomes[(5*3+1)*4+1],0);
  const receipt={schemaVersion:1,scope:"local-development",name:"teleportation",commit:"b".repeat(40),
    runId:"d66493f3-d5c7-41e0-a8af-6a145304a4c1",result:{wire,passes:true}};
  assert.ok(readReferenceFile("teleportation",JSON.stringify(receipt)).result.passes);
  wire.series.blocks[3]+=1e-4;
  assert.equal(readReferenceFile("teleportation",JSON.stringify(receipt)).result.passes,false);
  assert.throws(()=>compareReference("gates",wire));
  wire.series.blocks.pop();
  assert.throws(()=>compareReference("teleportation",wire));
});

it("D-30 checks all ordered derivatives and rejects a reversed normal",()=>{
  const wire=nativeReference("surfaceplots");
  const check=compareReference("surfaceplots",wire);
  assert.equal(check.count,252);assert.ok(check.passes);
  assert.deepEqual(wire.basis,["x","y","z"]);
  assert.ok(Math.abs(wire.series.geometry[1]-.25)<1e-12);
  assert.ok(Math.abs(wire.series.geometry[10]+.5)<1e-12);
  wire.series.normal[0]*=-1;
  assert.equal(compareReference("surfaceplots",wire).passes,false);
});
it("D-31 independently compares both construction paths and rechecks receipt values",()=>{
  const wire=nativeReference("surfaceatlas");
  assert.equal(compareReference("surfaceatlas",wire).count,280);
  const {typed,atlas}=wire.series;
  assert.ok(typed.every((v,i)=>Math.abs(v-atlas[i])<1e-12));
  assert.ok(Math.abs(typed[121]+1)<1e-12);
  const receipt={schemaVersion:1,scope:"local-development",name:"surfaceatlas",commit:"e".repeat(40),
    runId:"d66493f3-d5c7-41e0-a8af-6a145304a4c1",result:{wire,passes:true}};
  assert.ok(readReferenceFile("surfaceatlas",JSON.stringify(receipt)).result.passes);
  typed[0]+=1e-5;
  const result=readReferenceFile("surfaceatlas",JSON.stringify(receipt)).result;
  assert.equal(result.passes,false);
  assert.equal(result.groups.find(g=>!g.passes)?.field,"typed");
  assert.throws(()=>compareReference("surfaceplots",wire));
});
it("D-32 checks derivatives in the original parameter and detects altered or missing entries",()=>{
  const wire=nativeReference("graphplots");
  assert.equal(compareReference("graphplots",wire).count,144);
  assert.ok(wire.series.tangent[36]===0&&wire.series.tangent[37]===2);
  assert.ok(Math.abs(wire.series.tangent.at(-1)!+17/3)<1e-12);
  wire.series.tangent[1]*=-1;
  assert.equal(compareReference("graphplots",wire).passes,false);
  wire.series.position.pop();
  assert.throws(()=>compareReference("graphplots",wire));
});
it("D-33 replays the ordered overlay and rejects a different control grid",()=>{
  const wire=nativeReference("graphcontrols");
  assert.equal(compareReference("graphcontrols",wire).count,137);
  assert.deepEqual(wire.series.geometry,[1,2,2,1,3,4,4,3,0,0,1,0,1,-1,0,1,0]);
  assert.equal(wire.series.tangent[49],4);
  wire.series.geometry.reverse();
  assert.equal(compareReference("graphcontrols",wire).passes,false);
  wire.grid.reverse();
  assert.throws(()=>compareReference("graphcontrols",wire));
});
it("D-34 measures oblique solids and rejects an altered cone centroid",()=>{
  const wire=nativeReference("solids3d");
  assert.equal(compareReference("solids3d",wire).count,80);
  assert.ok(Math.abs(wire.series.volume[6]-5*Math.PI)<1e-11);
  assert.ok([0,.75,2].every((x,i)=>Math.abs(wire.series.centroid[9+i]-x)<1e-12));
  wire.series.centroid[11]=3;
  assert.equal(compareReference("solids3d",wire).passes,false);
});
it("D-35 rechecks corner order and rejects an incomplete axis record",()=>{
  const wire=nativeReference("transforms3d");
  assert.equal(compareReference("transforms3d",wire).count,165);
  assert.deepEqual(wire.series.corners.slice(0,3),[1.5,-1,3]);
  wire.series.corners.reverse();
  assert.equal(compareReference("transforms3d",wire).passes,false);
  wire.series.axis.pop();
  assert.throws(()=>compareReference("transforms3d",wire));
});
it("D-36 compares the delayed derivative before and after rebinding",()=>{
  const wire=nativeReference("calculuscmd");
  assert.equal(compareReference("calculuscmd",wire).count,35);
  wire.grid.forEach((x,i)=>{
    assert.ok(Math.abs(wire.series.first[i]-6*x-Math.cos(x))<1e-12);
    assert.ok(Math.abs(wire.series.second[i]-6+Math.sin(x))<1e-12);
    assert.ok(Math.abs(wire.series.rebound[i]-10*x-Math.cos(x))<1e-12);
    assert.equal(wire.series.replacement[i],x**3-2*x);
    assert.equal(wire.series.identity[i],1);
  });
  wire.series.rebound=wire.series.first;
  assert.equal(compareReference("calculuscmd",wire).passes,false);
});
it("D-37 checks polynomial values and exact root ordering independently",()=>{
  const wire=nativeReference("algebracmd");
  assert.equal(compareReference("algebracmd",wire).count,20);
  assert.deepEqual(wire.series.expanded,wire.grid.map(x=>(x+1)**5));
  assert.deepEqual(wire.series.factored,wire.grid.map(x=>x**4-1));
  assert.deepEqual(wire.series.roots,[2,3,.5,-2,2]);
  assert.deepEqual(wire.series.realCount,[0]);
  wire.series.roots.reverse();
  assert.equal(compareReference("algebracmd",wire).passes,false);
});
