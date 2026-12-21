import {constructionFixture} from "./wolframConstruction";
import {curveReference} from "./curveReference";
import {migrationFixture} from "./wolframMigration";
import {programFixture} from "./wolframProgramCommands";
import {symbolicFixture} from "./wolframSymbolicCommands";
import {solidFixture} from "./wolframSolidCommands";
import {graphFixture} from "./wolframGraphCommands";
import {surfaceFixture} from "./wolframSurfaceCommands";
import {gatesFixture,teleportationFixture} from "./wolframTeleportation";
import {bellFixture,channelFixture} from "./wolframPairs";
import {densityFromState,reduceDensity,densityEntanglement,evolveSpectralState,hermitianSpectrum,requireBoundedMathData,spectralExponential} from "@math3d/core";

export type ReferenceKind="curveinvariants"|"graphidentity"|"editreplay"|"scenebounds"|"journeyroots"|"boxmetrics"|"programplots"|"definitions"|"sessionplots"|"rationals"|"reductions"|"derivatives"|"polynomials"|"spectral"|"density"|"channels"|"bell"|"gates"|"teleportation"|"surfaceplots"|"surfaceatlas"|"graphplots"|"graphcontrols"|"solids3d"|"transforms3d";
type Series=Record<string,number[]>;
const basis=["00","01","10","11"];
export const referenceTolerance=1e-10;
export const referenceHamiltonian=[[0,0,0,1],[0,0,1,0],[0,1,0,0],[1,0,0,0]];

export function nativeReference(kind:ReferenceKind){
  if(kind==="graphidentity"||kind==="editreplay")return constructionFixture(kind);
  if(kind==="curveinvariants")return curveReference();
  if(kind==="scenebounds"||kind==="journeyroots")return migrationFixture(kind);
  if(kind==="boxmetrics"||kind==="programplots")return programFixture(kind);
  if(kind==="definitions"||kind==="sessionplots"||kind==="rationals"||kind==="reductions"||kind==="derivatives"||kind==="polynomials")return symbolicFixture(kind);
  if(kind==="solids3d"||kind==="transforms3d")return solidFixture(kind);
  if(kind==="graphplots"||kind==="graphcontrols")return graphFixture(kind);
  if(kind==="surfaceplots"||kind==="surfaceatlas")return surfaceFixture(kind);
  if(kind!=="spectral"&&kind!=="density"){
    const fixture={channels:channelFixture,bell:bellFixture,gates:gatesFixture,teleportation:teleportationFixture}[kind]();
    return {version:1,basis:[...basis],digits:15,...fixture};
  }
  if(kind==="density"){
    const q=Math.SQRT1_2,grid=[0,1/3,1/2,2/3,1];
    const states=grid.map(noise=>densityFromState([q,0,0,[0,-q]],noise));
    states.push(densityFromState([q,0,[0,q],0]));
    const parts=states.map(s=>reduceDensity(s.matrix,2));
    const witnesses=states.map(s=>densityEntanglement(s.matrix,2));
    const series:Series={
      joint:states.flatMap(s=>s.matrix.flat(2)),
      reducedA:parts.flatMap(s=>s.a.matrix.flat(2)),
      reducedB:parts.flatMap(s=>s.b.matrix.flat(2)),
      purity:states.map(s=>s.purity),entropy:states.map(s=>s.entropy),
      mutualInformation:parts.map(s=>s.mutualInformation),
      partialSpectrum:witnesses.flatMap(w=>w.values),negativity:witnesses.map(w=>w.negativity)
    };
    return {version:1,fixture:"Bell-noise/product",basis:[...basis],digits:15,grid,series};
  }
  const grid=Array.from({length:5},(_,i)=>i*Math.PI/8);
  const samples=evolveSpectralState(referenceHamiltonian,[1,0,0,0],Math.PI/2,5).samples;
  const series:Series={
    energies:hermitianSpectrum(referenceHamiltonian).values,
    operators:grid.flatMap(t=>spectralExponential(referenceHamiltonian,t,true).matrix.flat(2)),
    amplitudes:samples.flatMap(s=>s.state.flat()),
    probabilities:samples.flatMap(s=>s.probabilities)
  };
  return {version:1,fixture:"XX/00",basis:[...basis],digits:15,grid,series};
}

/** Treat imported reports as data. Recompute Native and disregard stored errors and verdicts. */
export function compareReference(kind:ReferenceKind,raw:unknown){
  requireBoundedMathData(raw);
  const native=nativeReference(kind),wire=raw as typeof native;
  if(!wire||wire.version!==1||wire.fixture!==native.fixture||wire.digits!==native.digits||
    JSON.stringify(wire.basis)!==JSON.stringify(native.basis)||
    !Array.isArray(wire.grid)||wire.grid.length!==native.grid.length||
    wire.grid.some((x,i)=>!Number.isFinite(x)||Math.abs(x-native.grid[i])>1e-14)||
    !wire.series||Object.keys(wire.series).length!==Object.keys(native.series).length)
    throw Error("Reference fixture, basis, grid or precision differs.");
  const groups=Object.entries(native.series).map(([field,expected])=>{
    const values=wire.series[field];
    if(!Array.isArray(values)||values.length!==expected.length||!values.every(Number.isFinite))
      throw Error("Malformed reference for "+field+".");
    const rows=expected.map((value,index)=>{
      const error=Math.abs(value-values[index]);
      return {index,native:value,reference:values[index],error,passes:error<=referenceTolerance};
    });
    const worst=rows.reduce((a,b)=>a.error>=b.error?a:b);
    return {field,rows,worst,passes:worst.passes};
  });
  return {kind,wire,groups,tolerance:referenceTolerance,passes:groups.every(g=>g.passes),
    count:groups.reduce((n,g)=>n+g.rows.length,0),maxError:Math.max(...groups.map(g=>g.worst.error))};
}

export function readReferenceFile(kind:ReferenceKind,text:string){
  if(text.length>512000)throw Error("Reference record exceeds 512 KB.");
  const data=JSON.parse(text);
  // Only read the declared experiment, provenance labels and raw result. Ignore saved verdicts.
  if(data?.name!==kind||data.schemaVersion!==1||data.scope!=="local-development"||
    typeof data.commit!=="string"||!/^[a-f0-9]{40}$/.test(data.commit)||
    typeof data.runId!=="string"||!/^[a-f0-9-]{36}$/.test(data.runId))
    throw Error("Choose a local "+kind+".json receipt from this experiment.");
  return {commit:data.commit as string,runId:data.runId as string,result:compareReference(kind,data.result?.wire)};
}
