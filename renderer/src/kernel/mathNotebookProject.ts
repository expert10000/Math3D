import {captureProjectResources,createMath3DProject,createProjectNote,exportProjectPackage,
  parseProjectPackage,structuralHash,upsertMath3DProjectNote} from "@math3d/core";
import {calculate,validateNotebook,type Notebook,type Result} from "./mathNotebook";
import {notebookScene} from "./mathNotebookScene";

const title="Symbolic notebook v1";
export const notebookKey="math3d.notebook.project.v1";
export const sizeLimit=2_000_000;

function buildProject(book:Notebook,results:Result[],selected:number) {
  validateNotebook(book);
  if(!Number.isInteger(selected)||!results[selected]||results.length!==book.cells.length)
    throw Error("Select a computed cell");
  const {workspace}=notebookScene(book,results[selected]);
  const sourceHash=structuralHash(book);
  let project=createMath3DProject(workspace,{stableKey:["notebook",sourceHash,selected],title:book.title.trim()});
  const add=(name:string,body:unknown)=>{
    project=upsertMath3DProjectNote(project,createProjectNote({
      projectId:project.identity.id,stableKey:name,kind:"text",title:name,body:JSON.stringify(body),createdAt:0,
    }));
  };
  // Each cell has its own note to stay within the project note size budget.
  add(title,{version:1,title:book.title,parameters:book.parameters,sourceHash,selected,count:book.cells.length});
  results.forEach(({id,fingerprint,dependencies,formula,run},index)=>{
    const {primary}=run;
    if(id!==book.cells[index].id || primary.backendId!=="native" || primary.evidence.check.status!=="proven")
      throw Error("Only checked Native cells can be saved");
    add(title+" · "+index,{cell:book.cells[index],fingerprint,dependencies,formula,
      engine:primary.backendId,version:primary.backendVersion,inputHash:primary.evidence.inputHash,
      outputHash:primary.evidence.outputHash,check:primary.evidence.check});
  });
  return project;
}

export function exportNotebook(book:Notebook,results:Result[],selected:number) {
  const project=buildProject(book,results,selected);
  return exportProjectPackage(project,captureProjectResources(project,()=>null));
}

export async function replayNotebook(raw:string,signal:AbortSignal) {
  if(raw.length>sizeLimit) throw Error("Project exceeds notebook size limit");
  signal.throwIfAborted();
  const {project}=parseProjectPackage(raw);
  function note(name:string) {
    const matches=project.notes?.filter(n=>n.title===name);
    if(matches?.length!==1) throw Error("Missing or duplicate notebook note");
    return JSON.parse(matches[0].body);
  }
  const header=note(title);
  if(header.version!==1 || !Number.isInteger(header.count) || header.count<1 || header.count>16)
    throw Error("Invalid notebook header");
  const cells=Array.from({length:header.count},(_,i)=>note(title+" · "+i).cell);
  const book=validateNotebook({version:1,title:header.title,parameters:header.parameters,cells});
  if(structuralHash(book)!==header.sourceHash) throw Error("Notebook source changed");
  // Never reuse a cached result or execute a provider chosen by an import.
  const results=await calculate(book,signal);
  const selected:number=header.selected;
  const rebuilt=buildProject(book,results,selected);
  if(structuralHash(rebuilt)!==structuralHash(project))
    throw Error("Notebook replay mismatch · check versions, cell evidence and scene documents");
  signal.throwIfAborted();
  return {book,results,selected,project:rebuilt};
}
