import {describe,it,expect,vi} from "vitest";
import {runScientificWorkflow} from "@math3d/core";
import {ARCHITECTURE_EXAMPLES,prepareArchitectureExample,compareArchitectureExample,retainArchitectureExample} from "./architectureExamples";
import {SCIENTIFIC_OPERATION_BINDINGS} from "../scientificOperationBindings";
import {loadScientificWorkflowDocuments,loadScientificWorkflowRuns,loadScientificRunEvidence} from "../scientificWorkflowStorage";
import {projectArchitectureEvidence} from "./architectureEvidence";
describe("ARCH-10 reviewed runnable examples",()=>{
  for(const example of ARCHITECTURE_EXAMPLES)it("executes actual native binding: "+example.id,async()=>{
    const prepared=prepareArchitectureExample(example);
    const run=await runScientificWorkflow({...prepared,bindings:SCIENTIFIC_OPERATION_BINDINGS});
    expect(run.steps[0].implementationId).toBe(prepared.operation.implementationId);
    expect(compareArchitectureExample(example,run.steps[0].output).outcome).toBe("pass");
  });
  it("rejects changed input or operation before execution",()=>{
    const example=ARCHITECTURE_EXAMPLES[0];
    expect(()=>prepareArchitectureExample({...example,input:{a:0,b:0,c:1}})).toThrow();
    expect(()=>prepareArchitectureExample({...example,operationId:"invalid"})).toThrow();
  });
  it("round-trips an actual result and independent evidence through existing stores",async()=>{
    const data=new Map<string,string>();
    vi.stubGlobal("localStorage",{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)});
    try{
      const example=ARCHITECTURE_EXAMPLES[0],revision="a".repeat(40);
      const prepared=prepareArchitectureExample(example,revision);
      const run=await runScientificWorkflow({...prepared,bindings:SCIENTIFIC_OPERATION_BINDINGS});
      const saved=retainArchitectureExample(example,prepared.steps,run,revision);
      expect(loadScientificWorkflowDocuments()[0].id).toBe(saved.workflow.id);
      expect(loadScientificWorkflowRuns()[0].steps[0].output).toEqual(run.steps[0].output);
      const records=projectArchitectureEvidence(loadScientificWorkflowRuns(),loadScientificRunEvidence(),new Set([example.operationId]),revision);
      expect(records[0]).toMatchObject({runId:saved.stored.id,status:"pass",observed:"pass",revision});
      expect(projectArchitectureEvidence(loadScientificWorkflowRuns(),loadScientificRunEvidence(),new Set([example.operationId]),"b".repeat(40))[0].status).toBe("stale");
      const another=retainArchitectureExample(example,prepared.steps,run,revision);
      expect(another.workflow.id).not.toBe(saved.workflow.id);
      expect(loadScientificWorkflowDocuments()).toHaveLength(2);
    }finally{vi.unstubAllGlobals();}
  });
});
