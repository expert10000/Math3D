import {checkTwoStateEvolution,readTwoState,pauliXStudy,canonicalJsonStringify as json,
  mathResource,mathResourceReference,readMathResource,createMixedWorkspaceDocument,createMath3DProject,
  captureProjectResources,exportProjectPackage,parseProjectPackage,structuralHash,type TwoStateInput} from "@math3d/core";

type Study=ReturnType<typeof checkTwoStateEvolution>;
export function quantumInput(controls:string[],basis:string){
  if(controls.length!==3||controls.some(v=>!v.trim())||!["0","1","+"].includes(basis))throw Error("Invalid two-state controls.");
  const [x,y,z]=controls.map(Number),input=pauliXStudy();
  input.matrix=[[[z,0],[x,-y]],[[x,y],[-z,0]]];
  input.initial=basis==="0"?[[1,0],[0,0]]:basis==="1"?[[0,0],[1,0]]:
    [[Math.SQRT1_2,0],[Math.SQRT1_2,0]];
  input.times=Array.from({length:257},(_,i)=>i*Math.PI/128);
  return readTwoState(input);
}
function controlsFor(input:TwoStateInput){
  const [[a],[b]]=input.matrix;
  const controls=[b[0],b[1],a[0]].map(String);
  const basis=["0","1","+"].find(id=>json(quantumInput(controls,id))===json(input));
  if(!basis)throw Error("This study uses a different basis, Hamiltonian or sampling convention.");
  return {controls,basis};
}
function pack(r:Study,index:number){
  if(!Number.isInteger(index)||!r.samples[index]||!r.check.passes)throw Error("Select a checked sample.");
  const definition=mathResource("math-definition",{input:r.input,index,method:"two-state-v1"});
  const output=mathResource("math-output",{definition:definition.id,energies:r.energies,
    amplitudes:r.samples.map(s=>s.state),sample:r.samples[index],maxAmplitudeError:r.check.maxError});
  const links=[definition,output];
  const workspace=createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],constructions:[],results:[],
    artifacts:links.map(e=>e.artifact),relations:[],committedSelection:null});
  const project=createMath3DProject(workspace,{stableKey:output.id,title:"Kernel Lab · Two-state evolution"});
  return {project,links};
}
export function exportQuantumLab(r:Study,index:number){
  controlsFor(r.input);
  const {project,links}=pack(r,index);
  return exportProjectPackage(project,captureProjectResources(project,item=>links.find(e=>e.id===item.id)?.bytes??null));
}
export function replayQuantumLab(raw:string){
  if(raw.length>1048576)throw Error("Project exceeds 1 MiB.");
  const {project,resources}=parseProjectPackage(raw);
  const links=project.workspace.artifacts;
  const def=links.find(e=>e.handle.role==="math-definition");
  if(links.length!==2||!def)throw Error("Expected one two-state definition and output.");
  const ref=mathResourceReference(def);
  const {input,index}=readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!) as {input:unknown;index:number};
  const source=readTwoState(input),editor=controlsFor(source),result=checkTwoStateEvolution(source);
  if(structuralHash(pack(result,index).project)!==structuralHash(project))throw Error("Trajectory replay mismatch.");
  return {...editor,result,index};
}
