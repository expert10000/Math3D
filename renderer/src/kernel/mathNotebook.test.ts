import {it} from "vitest";
import assert from "node:assert/strict";
import {calculate, example, type Notebook} from "./mathNotebook";

const signal=new AbortController().signal;
it("recomputes dependent cells in topological order and preserves independent jobs",async()=>{
  const book:Notebook={...example,cells:[{id:"g",text:"d+f",method:"expand"},...example.cells,
    {id:"f2",text:"x+2",method:"integrate"}]};
  const a=await calculate(book,signal);
  assert.equal(a[2].formula,"3*x^2-3");
  assert.deepEqual(a[0].dependencies,["d","f"]);
  book.cells[1]={...book.cells[1],text:"x^2"};
  const b=await calculate(book,signal,a);
  assert.equal(b[0].formula,"x^2+2*x");
  assert.notEqual(a[0].run.primary.jobId,b[0].run.primary.jobId);
  assert.equal(a[3].run.primary.jobId,b[3].run.primary.jobId);
  assert.equal(b[3].formula,"1/2*x^2+2*x");
});
it("blocks cycles, duplicate or missing names, executable input and cancellation",async()=>{
  for(const text of ["f","d","missing","process.exit()","1/x"])
    await assert.rejects(calculate({...example,cells:[{...example.cells[0],text},example.cells[1]]},signal));
  await assert.rejects(calculate({...example,cells:[example.cells[0],example.cells[0]]},signal));
  const job=new AbortController();
  const running=calculate(example,job.signal);
  job.abort();
  await assert.rejects(running,/abort/i);
});

import {notebookScene} from "./mathNotebookScene";
it("rebuilds graph, linked extrusion and parameter sphere together",async()=>{
  const a=await calculate(example,signal);
  const book={...example,parameters:{a:5,b:-2}};
  const b=await calculate(book,signal,a);
  assert.equal(b[0].formula,"x^3-5*x-2");
  assert.equal(b[1].formula,"3*x^2-5");
  const {workspace}=notebookScene(book,b[0]);
  assert.deepEqual(workspace.entries.map(e=>e.module),["graph2d","surface","geometry"]);
  assert.equal(workspace.relations[0].kind,"promoted-from");
  assert.equal(workspace.entries[2].expected.structuralHash!==notebookScene(example,a[0]).workspace.entries[2].expected.structuralHash,true);
  await assert.rejects(calculate({...book,parameters:{a:0,b:1}},signal));
});

import {checkClaim} from "./mathNotebookProof";
import {traceAlgorithm,replay} from "./algorithmTrace";
it("replays the native derivation and compares expanded and factored claims",async()=>{
  const [,r]=await calculate(example,signal);
  assert.match(replay(traceAlgorithm(r.input,"differentiate","real")),/Native replay matches/);
  assert.ok(checkClaim(example.cells[1],r,"3*(x-1)*(x+1)").ok);
  assert.match(checkClaim(example.cells[1],r,"3*x^2+3").detail,/Different coefficient at x\^0/);
  assert.throws(()=>checkClaim(example.cells[1],{...r,input:"x"},"1"),/changed/);
});

import {exportNotebook,replayNotebook} from "./mathNotebookProject";
import {parseProjectPackage,exportProjectPackage,replaceMath3DProjectWorkspace} from "@math3d/core";
it("reopens all three documents and freshly verifies the saved study",async()=>{
  const results=await calculate(example,signal);
  const raw=exportNotebook(example,results,1);
  const reopened=await replayNotebook(raw,signal);
  assert.deepEqual(reopened.book,example);
  assert.equal(reopened.selected,1);
  assert.equal(reopened.project.workspace.entries.length,3);
  assert.notEqual(reopened.results[0].run.primary.jobId,results[0].run.primary.jobId);
  assert.equal(exportNotebook(reopened.book,reopened.results,1),raw);
  const {project,resources}=parseProjectPackage(raw);
  const replaced=replaceMath3DProjectWorkspace(project,notebookScene(example,results[0]).workspace);
  await assert.rejects(replayNotebook(exportProjectPackage(replaced,resources),signal),/mismatch/);
  await assert.rejects(replayNotebook(raw.replace("x^3 - a*x","x^2 - a*x"),signal));
  await assert.rejects(replayNotebook(raw,AbortSignal.abort()));
});
