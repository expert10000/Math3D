import {describe,expect,it} from "vitest";
import {adaptCurveDefinition,createCurveAnalysisResultStore} from "./infrastructure";
import {curveFromSceneDefinition} from "./curveScene";
import {analyzeCurveReport,curveReportReliability,DEFAULT_REPORT_SETTINGS} from "./curveReportAnalysis";
import {createCurveReportSnapshot,parseCurveReportSnapshot} from "./curveReportSnapshot";
import {curveReportPublicationHtml,curveReportPublicationCsv} from "./curveReportPublication";
import {curveScenePublicationHtml} from "./curveScenePublication";
import {curveWorkflowDocument} from "./curveWorkflowPublication";
import {makeWorkflowEvidence,workflowSource,workflowEvidenceHtml,workflowEvidenceCsv} from "./curveWorkflowEvidence";
import {curveReportEntries,curveReportHtml} from "./curveReport";
import {applyCurveAnalysisPreset,beginCurveAnalysisPreset,createCurveResultLifecycleState,deriveCurveResultCards,curveResultToCsv,curveResultToJson,curveResultPublication} from "./resultLifecycle";
import {resultPublicationJson} from "../results/resultPublication";
import {executeCurvePublication} from "./curvePublicationExecution";
import {CURVE_PUBLICATION_LIMITS,checkCurvePublicationInput,type CurvePublicationInput,type CurvePublicationFormat,type CurvePublicationRequest} from "./curvePublicationProtocol";
import {CurvePublicationCoordinator,type CurvePublicationWorkerLike} from "./curvePublicationCoordinator";

const definition=adaptCurveDefinition({id:"curve",label:"Curve <A>",revision:1,representation:"parametric",dimension:2,expressions:{x:"t",y:"t*t"},domain:{parameter:"t",min:0,max:1,closed:false,periodic:false}});
const curve=curveFromSceneDefinition(definition);
const evidence=makeWorkflowEvidence({kind:"contacts",label:"Contacts <script>",sources:[workflowSource(definition)],settings:{tolerance:.001},method:"Recorded numerical study",warnings:["No global bound"],summary:{residual:0},columns:["t","residual"],rows:[[.5,0]],series:[]});
const snapshot=createCurveReportSnapshot({id:"snapshot",name:"Study",createdAt:1000,definition,analysis:analyzeCurveReport(definition,curve,{samples:65}),results:[],reliability:curveReportReliability(definition,curve,DEFAULT_REPORT_SETTINGS),viewerImage:null,publication:{title:"Report <&>",author:"Author",notes:"Notes",landscape:false},workflows:[evidence]});
const request=(input:CurvePublicationInput,format:CurvePublicationFormat):CurvePublicationRequest=>({requestId:"publication",key:"current",input:structuredClone(input),format});

describe("background Curve publication fidelity",()=>{
  it.each(["html","pdf","csv","json"] as const)("keeps the existing %s snapshot format byte for byte",format=>{
    const text=executeCurvePublication(request({kind:"snapshot",snapshot},format));
    expect(text).toBe(format==="html"||format==="pdf"?curveReportPublicationHtml(snapshot):format==="csv"?curveReportPublicationCsv(snapshot):JSON.stringify(snapshot,null,2));
  });
  it("seals publication edits in the worker without changing the saved snapshot",()=>{
    const draft={...snapshot,publication:{...snapshot.publication,title:"New publication title"}};
    const result=parseCurveReportSnapshot(JSON.parse(executeCurvePublication(request({kind:"snapshot",snapshot:draft},"json"))));
    expect(result.publication.title).toBe("New publication title");expect(result.checksum).not.toBe(snapshot.checksum);expect(snapshot.publication.title).toBe("Report <&>");
  });
  it("preserves scene inventory, escaping and missing retained-report labels",()=>{
    const study={id:"scene",name:"Scene <script>",createdAt:1000,rows:[{id:"curve",name:"Curve <A>",group:"",visible:true,locked:false,reportId:snapshot.id,origin:"source"},{id:"missing",name:"Missing",group:"",visible:false,locked:true,reportId:"missing",origin:"source"}],findings:[],evidence:[evidence]};
    const html=executeCurvePublication(request({kind:"scene",study,reports:[snapshot]},"html"));
    expect(html).toBe(curveScenePublicationHtml(study,[snapshot]));expect(html).toContain("retained report unavailable");expect(html).toContain("Scene &lt;script&gt;");expect(html).toContain("Retained workflow studies");
  });
  it.each(["html","csv","json","preview"] as const)("keeps workflow %s formatting and its recorded source generation",format=>{
    expect(executeCurvePublication(request({kind:"workflow",evidence},format))).toBe(format==="html"?curveWorkflowDocument(evidence):format==="csv"?workflowEvidenceCsv(evidence):format==="preview"?workflowEvidenceHtml(evidence):JSON.stringify(evidence,null,2));
  });
  it("keeps result, legacy-document and receipt exports, including withheld historical values",()=>{
    const applied=applyCurveAnalysisPreset({state:beginCurveAnalysisPreset(createCurveResultLifecycleState(),definition,"curvature-lab"),store:createCurveAnalysisResultStore(),definition,points:[{x:0,y:0,z:0},{x:.5,y:.25,z:0},{x:1,y:1,z:0}],now:1});
    const card=deriveCurveResultCards(applied.store,definition,applied.state)[0];
    for(const d of [definition,{...definition,identity:{...definition.identity,curveRevision:2}}]){
      expect(executeCurvePublication(request({kind:"result",card,definition:d},"json"))).toBe(curveResultToJson(card,d));
      expect(executeCurvePublication(request({kind:"result",card,definition:d},"csv"))).toBe(curveResultToCsv(card,d));
      expect(executeCurvePublication(request({kind:"receipt",card,definition:d},"json"))).toBe(resultPublicationJson(curveResultPublication(card,d)));
      const entries=curveReportEntries(d,[card],[]);
      expect(executeCurvePublication(request({kind:"results",definition:d,entries},"html"))).toBe(curveReportHtml(d,entries));
    }
  });
  it("rejects unsupported formats and bounds inputs without UI-thread serialization",()=>{
    expect(()=>executeCurvePublication(request({kind:"scene",study:{id:"x",name:"x",createdAt:1,rows:[]},reports:[]},"csv"))).toThrow(/Unsupported/);
    expect(()=>checkCurvePublicationInput({notes:"x".repeat(CURVE_PUBLICATION_LIMITS.inputBytes/2+1)})).toThrow(/32 MiB/);
  });
});

class Worker implements CurvePublicationWorkerLike{
  onmessage:CurvePublicationWorkerLike["onmessage"]=null;onerror:CurvePublicationWorkerLike["onerror"]=null;onmessageerror:CurvePublicationWorkerLike["onmessageerror"]=null;
  request:CurvePublicationRequest|null=null;terminated=false;
  postMessage(value:CurvePublicationRequest){this.request=value;}
  terminate(){this.terminated=true;}
  complete(){this.onmessage?.({data:{...this.request!,type:"result",text:executeCurvePublication(this.request!)}} as MessageEvent);}
}
describe("publication worker lifecycle",()=>{
  it("captures immutable inputs and cleans up completed workers",async()=>{
    const worker=new Worker(),coordinator=new CurvePublicationCoordinator(()=>worker,()=>"current"),input=structuredClone(snapshot);
    const job=coordinator.submit({key:"current",input:{kind:"snapshot",snapshot:input},format:"html"});input.publication.title="Mutated";worker.complete();
    expect(await job.promise).toEqual({state:"ready",text:curveReportPublicationHtml(snapshot)});expect(worker.terminated).toBe(true);expect(worker.onmessage).toBeNull();
  });
  it("terminates cancelled/superseded jobs, ignores late output, and permits retry",async()=>{
    const workers:Worker[]=[],coordinator=new CurvePublicationCoordinator(()=>{const w=new Worker();workers.push(w);return w;},()=>"current");
    const input={key:"current",input:{kind:"snapshot" as const,snapshot},format:"html" as const};
    const first=coordinator.submit(input),late=workers[0].onmessage,next=coordinator.submit(input);
    expect((await first.promise).state).toBe("superseded");expect(workers[0].terminated).toBe(true);
    late?.({data:{...workers[0].request!,type:"result",text:"obsolete"}} as MessageEvent);
    next.cancel();expect((await next.promise).state).toBe("cancelled");
    const retry=coordinator.submit(input);workers[2].complete();expect((await retry.promise).state).toBe("ready");
  });
  it("rejects changed evidence and mismatched response formats",async()=>{
    let key="current";const worker=new Worker(),coordinator=new CurvePublicationCoordinator(()=>worker,()=>key),input={key,input:{kind:"snapshot" as const,snapshot},format:"html" as const};
    const job=coordinator.submit(input);key="new";worker.complete();expect((await job.promise).state).toBe("stale");
    key="current";const mismatch=coordinator.submit(input);worker.onmessage?.({data:{...worker.request!,type:"result",format:"csv",text:"wrong"}} as MessageEvent);expect((await mismatch.promise).state).toBe("failed");
  });
  it("settles deadlines, startup and transfer errors and oversized output",async()=>{
    const worker=new Worker(),coordinator=new CurvePublicationCoordinator(()=>worker,()=>"current"),input={key:"current",input:{kind:"snapshot" as const,snapshot},format:"html" as const};
    const timeout=coordinator.submit(input,{timeoutMs:5});expect((await timeout.promise).state).toBe("timed-out");expect(worker.terminated).toBe(true);
    const failed=coordinator.submit(input);worker.onerror?.(new Event("error"));expect((await failed.promise).state).toBe("failed");
    const unreadable=coordinator.submit(input);worker.onmessageerror?.({} as MessageEvent);expect((await unreadable.promise).state).toBe("failed");
    const large=coordinator.submit(input);worker.onmessage?.({data:{...worker.request!,type:"result",text:"x".repeat(CURVE_PUBLICATION_LIMITS.outputBytes+1)}} as MessageEvent);expect((await large.promise).state).toBe("failed");
    const startup=new CurvePublicationCoordinator(()=>{throw new Error("Unavailable");},()=>"current");expect((await startup.submit(input).promise).state).toBe("failed");
  });
});
