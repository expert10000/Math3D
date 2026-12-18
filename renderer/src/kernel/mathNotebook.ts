import {createStableDocumentId, structuralHash} from "@math3d/core";
import {defaults, executeMath, local} from "./mathRuntime";
import {parseOperation} from "./mathProviders";
import {resultFormula} from "./kernelLab";
import type {Run} from "./providerComparison";

export const methods = ["simplify", "expand", "differentiate", "integrate", "factor"] as const;
export type Cell = {id:string; method:typeof methods[number]; text:string};
export type Notebook = {version:1; title:string; cells:Cell[]};
export type Result = {id:string; input:string; formula:string; run:Run};
export const example:Notebook = {version:1, title:"Polynomial study", cells:[
  {id:"f", method:"expand", text:"x^3 - 3*x + 1"},
  {id:"d", method:"differentiate", text:"x^3 - 3*x + 1"},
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

async function compute(cell:Cell, input:string, signal:AbortSignal):Promise<Result> {
  const request=parseOperation(input,cell.method,"real");
  if(request.outer) throw Error("Expected a polynomial over the rationals");
  const source={documentId:createStableDocumentId("notebook",[cell.id,input,cell.method]),
    generation:1, revision:1, structuralHash:structuralHash([cell,input])};
  const run=await executeMath(request,{...defaults,provider:"native",exact:true},local,undefined,
    signal,{source,current:()=>signal.aborted?null:source});
  signal.throwIfAborted();
  const formula=resultFormula(run);
  if (!formula || run.primary.evidence.check.status!=="proven") throw Error("Unverified polynomial");
  return {id:cell.id,input,formula,run};
}

export async function calculate(book:Notebook, signal:AbortSignal) {
  const results:Result[]=[];
  for(const cell of validateNotebook(book).cells) {
    signal.throwIfAborted();
    results.push(await compute(cell,cell.text,signal));
  }
  return results;
}
