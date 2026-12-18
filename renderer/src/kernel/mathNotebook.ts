import {inspectArchitectureAst, type ArchitectureAstNode} from "../components/architectureAstExplorerModel";
import {createStableDocumentId, structuralHash} from "@math3d/core";
import {defaults, executeMath, local} from "./mathRuntime";
import {parseOperation} from "./mathProviders";
import {resultFormula} from "./kernelLab";
import type {Run} from "./providerComparison";

export const methods = ["simplify", "expand", "differentiate", "integrate", "factor"] as const;
export type Cell = {id:string; method:typeof methods[number]; text:string};
export type Notebook = {version:1; title:string; cells:Cell[]};
export type Result = {dependencies:string[]; fingerprint:string; id:string; input:string; formula:string; run:Run};
export const example:Notebook = {version:1, title:"Polynomial study", cells:[
  {id:"f", method:"expand", text:"x^3 - 3*x + 1"},
  {id:"d", method:"differentiate", text:"f"},
]};

export function validateNotebook(value:unknown):Notebook {
  const book=value as Notebook;
  if (!book || book.version!==1 || typeof book.title!=="string" || !book.title.trim() ||
      book.title.length>100 || !Array.isArray(book.cells) || !book.cells.length || book.cells.length>16)
    throw Error("Provide a title and 1–16 cells");
  const ids=new Set<string>();
  for (const cell of book.cells) {
    if (!cell || typeof cell.id!=="string" || !/^[a-z][a-z0-9]{0,11}$/.test(cell.id) ||
        ["x","pi","e","sin","cos","exp","sqrt","abs"].includes(cell.id) || ids.has(cell.id) ||
        !methods.includes(cell.method) || typeof cell.text!=="string" || !cell.text.trim() || cell.text.length>2048)
      throw Error("Use unique lowercase cell names, a supported method and a formula");
    ids.add(cell.id);
  }
  return book;
}

async function compute(cell:Cell, input:string, dependencies:string[], fingerprint:string, signal:AbortSignal):Promise<Result> {
  const request=parseOperation(input,cell.method,"real");
  if(request.outer) throw Error("Expected a polynomial over the rationals");
  const source={documentId:createStableDocumentId("notebook",[cell.id,input,cell.method]),
    generation:1, revision:1, structuralHash:fingerprint};
  const run=await executeMath(request,{...defaults,provider:"native",exact:true},local,undefined,
    signal,{source,current:()=>signal.aborted?null:source});
  signal.throwIfAborted();
  const formula=resultFormula(run);
  if (!formula || run.primary.evidence.check.status!=="proven") throw Error("Unverified polynomial");
  return {id:cell.id,input,formula,run,dependencies,fingerprint};
}

function references(cell:Cell, names:string[]) {
  const inspected=inspectArchitectureAst(cell.text,["x",...names].join(","));
  if(!inspected.ok) throw Error(cell.id+" · "+inspected.message);
  const uses:{name:string;start:number;end:number}[]=[];
  function walk(node:ArchitectureAstNode) {
    if(node.node.kind==="symbol" && node.node.id!=="x") uses.push({name:node.node.id,...node.span});
    node.children.forEach(walk);
  }
  walk(inspected.root);
  return uses.sort((a,b)=>b.start-a.start);
}

// Only substitute parsed symbol spans, never substrings or executable source.
export async function calculate(input:Notebook, signal:AbortSignal, cache:Result[]=[]):Promise<Result[]> {
  const book=structuredClone(validateNotebook(input));
  const cells=new Map(book.cells.map(c=>[c.id,c]));
  const completed=new Map<string,Result>();
  const visiting=new Set<string>();
  async function visit(id:string):Promise<Result> {
    signal.throwIfAborted();
    const existing=completed.get(id);
    if(existing) return existing;
    const cell=cells.get(id);
    if(!cell) throw Error("Missing cell "+id);
    if(visiting.has(id)) throw Error("Cycle · "+[...visiting,id].join(" → "));
    visiting.add(id);
    const uses=references(cell,[...cells.keys()]);
    const dependencies=[...new Set(uses.map(u=>u.name))].reverse();
    const hashes:string[]=[];
    for(const dep of dependencies) hashes.push((await visit(dep)).fingerprint);
    let text=cell.text;
    for(const use of uses) {
      text=text.slice(0,use.start)+"("+completed.get(use.name)!.formula+")"+text.slice(use.end);
      if(text.length>2048) throw Error(id+" · Expanded formula too long");
    }
    const fingerprint=structuralHash([cell,text,hashes,local.native!.version]);
    let result=cache.find(r=>r.fingerprint===fingerprint);
    if(!result) {
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      signal.throwIfAborted();
      try {result=await compute(cell,text,dependencies,fingerprint,signal);}
      catch(error) {signal.throwIfAborted();throw Error(id+" · "+(error as Error).message);}
    }
    completed.set(id,result);
    visiting.delete(id);
    return result;
  }
  for(const cell of book.cells) await visit(cell.id);
  signal.throwIfAborted();
  return book.cells.map(c=>completed.get(c.id)!);
}
