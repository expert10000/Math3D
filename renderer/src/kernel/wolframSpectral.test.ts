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

it("D-36 and D-37 agree with independent formulas and reject altered or missing evidence",()=>{
  for(const kind of ["derivatives","polynomials"] as const){
    const wire=nativeReference(kind);
    const primitive=(x:number)=>x*x*x/3-1.5*x*x+x;
    const checks:Record<string,(x:number)=>number>={
      sine:Math.cos,chain:x=>2*x*Math.cos(x*x),second:x=>12*x*x,third:x=>60*x*x-18,
      product:x=>(1+x)*Math.exp(x),expanded:x=>(x+1)**3*(x-2),primitive,definite:x=>primitive(x)-primitive(1)
    };
    for(const [key,values] of Object.entries(wire.series)){
      assert.equal(values.length,wire.grid.length);
      values.forEach((v,i)=>assert.ok(Math.abs(v-checks[key](wire.grid[i]))<1e-12,key));
    }
    assert.equal(compareReference(kind,wire).count,kind==="derivatives"?45:27);
    const values=Object.values(wire.series)[0];
    values[0]+=.01;
    assert.equal(compareReference(kind,wire).passes,false);
    values.pop();
    assert.throws(()=>compareReference(kind,wire));
  }
});

it("D-38 compares exact reduced components, including zero and negative fractions",()=>{
  const wire=nativeReference("rationals");
  assert.deepEqual(wire.series.numerator,[-4,-1,-2,-1,0,1,2,1,4]);
  assert.deepEqual(wire.series.denominator,[3,1,3,3,1,3,3,1,3]);
  wire.series.sum.forEach((v,i)=>assert.ok(Math.abs(v-(2*i-7)/6)<1e-14));
  assert.equal(compareReference("rationals",wire).count,27);
  wire.series.denominator[0]*=-1;
  assert.equal(compareReference("rationals",wire).passes,false);
});

it("D-39 compares the transformed values and rejects incorrect branches and missing points",()=>{
  const wire=nativeReference("reductions");
  wire.grid.forEach((x,i)=>{
    assert.equal(wire.series.factor[i],1.5*(x*x*x-3*x+2));
    assert.equal(wire.series.identity[i],1);
    assert.equal(wire.series.absolute[i],Math.abs(x));
  });
  assert.equal(compareReference("reductions",wire).count,27);
  wire.series.absolute[0]*=-1;
  assert.equal(compareReference("reductions",wire).passes,false);
  wire.series.identity.pop();
  assert.throws(()=>compareReference("reductions",wire));
});

it("D-40 holds the original derivative after reassignment at all nine rational points",()=>{
  const wire=nativeReference("definitions");
  assert.deepEqual(wire.series.original,wire.grid.map(x=>x**3-3*x+1));
  assert.deepEqual(wire.series.snapshot,wire.grid.map(x=>3*x*x-3));
  assert.deepEqual(wire.series.redefined,wire.grid.map(x=>x*x));
  assert.equal(compareReference("definitions",wire).count,27);
  wire.series.snapshot[1]++;
  assert.equal(compareReference("definitions",wire).passes,false);
});
it("D-41 compares sampled values, tangents, endpoints and the computed Geometry width",()=>{
  const wire=nativeReference("sessionplots");
  assert.deepEqual(wire.series.values,wire.grid.map(x=>3*x*x-3));
  assert.deepEqual(wire.series.slopes,wire.grid.map(x=>6*x));
  assert.deepEqual(wire.series.boundsAndWidth,[-3,3,9]);
  assert.equal(compareReference("sessionplots",wire).count,21);
  wire.series.boundsAndWidth[2]=4;
  assert.equal(compareReference("sessionplots",wire).passes,false);
  wire.series.slopes.pop();
  assert.throws(()=>compareReference("sessionplots",wire));
});

it("D-42 compares committed widths through volume, area and diagonal",()=>{
 const wire=nativeReference("boxmetrics");
 for(const [i,x] of wire.grid.entries()){
   const w=1+2*x*x;
   assert.equal(wire.series.volume[i],6*w);
   assert.equal(wire.series.area[i],10*w+12);
   assert.ok(Math.abs(wire.series.diagonal[i]-Math.sqrt(w*w+13))<1e-12);
 }
 assert.equal(compareReference("boxmetrics",wire).count,27);
 wire.series.volume[3]++;
 assert.equal(compareReference("boxmetrics",wire).passes,false);
});
it("D-43 compares the full derivative plot and the committed dimensions",()=>{
 const wire=nativeReference("programplots");
 assert.deepEqual(wire.series.dimensions,[9,2,3]);
 assert.deepEqual(wire.series.ordinates,wire.grid.map(x=>x**3-2*x+5));
 assert.deepEqual(wire.series.slopes,wire.grid.map(x=>3*x*x-2));
 assert.deepEqual(wire.series.intercepts,wire.grid.map(x=>5-2*x**3));
 assert.equal(compareReference("programplots",wire).count,30);
 wire.series.dimensions[0]=1;
 assert.equal(compareReference("programplots",wire).passes,false);
 wire.series.slopes.pop();
 assert.throws(()=>compareReference("programplots",wire));
});
it("D-44 compares both mesh extrema for the translated scene",()=>{
 const data=nativeReference("scenebounds");
 assert.deepEqual(data.series.minimum,data.grid.flatMap(x=>[x-(1+x*x)/2,0,-3.5]));
 assert.deepEqual(data.series.maximum,data.grid.flatMap(x=>[x+(1+x*x)/2,2,-.5]));
 assert.equal(compareReference("scenebounds",data).count,54);
 data.series.maximum[5]++;
 assert.equal(compareReference("scenebounds",data).passes,false);
});
it("D-45 compares the algebra Journey plan against analytic roots, coefficients and tangent values",()=>{
 const data=nativeReference("journeyroots");
 assert.deepEqual(data.series.coefficients,[-3,0,3]);
 assert.deepEqual(data.series.roots,[-1,1]);
 assert.deepEqual(data.series.values,data.grid.map(x=>3*x*x-3));
 assert.deepEqual(data.series.slopes,data.grid.map(x=>6*x));
 assert.equal(compareReference("journeyroots",data).count,23);
 data.series.roots.reverse();
 assert.equal(compareReference("journeyroots",data).passes,false);
 data.series.slopes.pop();
 assert.throws(()=>compareReference("journeyroots",data));
});
it("D-46 keeps the renamed endpoint's midpoint and distance after graph import",()=>{
 const data=nativeReference("graphidentity");
 assert.deepEqual(data.series.midpoints.slice(-3),[2,2.5,2]);
 assert.equal(data.series.distances.at(-1),2.5);
 assert.equal(compareReference("graphidentity",data).count,36);
 data.series.distances[0]+=0.01;
 assert.equal(compareReference("graphidentity",data).passes,false);
});
it("D-47 compares both restores and all three committed volumes on the same ID",()=>{
 const data=nativeReference("editreplay");
 assert.deepEqual(data.series.widths.slice(-5),[4,9,6,9,4]);
 assert.deepEqual(data.series.volumes.slice(-5),[24,54,36,54,24]);
 assert.equal(compareReference("editreplay",data).count,90);
 data.series.widths[3]=6;
 assert.equal(compareReference("editreplay",data).passes,false);
 data.series.volumes.pop();
 assert.throws(()=>compareReference("editreplay",data));
});
