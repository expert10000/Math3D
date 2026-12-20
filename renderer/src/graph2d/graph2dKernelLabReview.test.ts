import {expect, it} from "vitest";
import {applyGraph2DAuthoring, createEmptyGraph2DDocument, prepareCurveDocumentDifferential,
  promoteGraph2DToCurve, runGraphCommand, type Graph2DDocument, type Graph2DParametricDraft} from "@math3d/core";
import {Graph2DCommandAdapter} from "@math3d/kernel";
import {createCurveAtlasPreset} from "../../../packages/core/src/atlas/atlasDocuments";
import {graphReview} from "../kernel/graphReview";
import {graph2DAuthoringPresets} from "./graph2dAuthoringPresets";

const color="#0369a1";
const command="Show[Plot[x^2,{x,0,1}],ParametricPlot[{Cos[q],Sin[q]},{q,0,2 Pi}]]";
function insert(adapter:Graph2DCommandAdapter,draft:Graph2DParametricDraft){
  const scene=applyGraph2DAuthoring(adapter.document(),{type:"create-parametric",draft});
  return adapter.commitScene(scene,"create-parametric");
}
function inspect(graph:Graph2DDocument) {
  const promotion=promoteGraph2DToCurve(graph,graph.source.objects[0]!.id);
  expect(promotion.trace.sourceDocumentId).toBe(graph.identity.id);
  const differential=prepareCurveDocumentDifferential(promotion.document);
  if(differential.status!=="ready") throw Error(differential.reason);
  const result=differential.plan.evaluate([Math.PI/2],{method:"automatic"});
  expect(result.position?.[0]).toBeCloseTo(0,10);
  expect(result.position?.[1]).toBeCloseTo(1,10);
  expect(result.tangents?.[0]?.[0]).toBeCloseTo(-1,10);
  expect(result.tangents?.[0]?.[1]).toBeCloseTo(0,10);
  expect(result.hessians?.[1]?.[0]?.[0]).toBeCloseTo(-1,10);
  return differential.plan.axes;
}
it("GC-06 reviews the selected layer, commits once and replays its origin and exact map",()=>{
  const plot=runGraphCommand(command);
  const adapter=new Graph2DCommandAdapter(createEmptyGraph2DDocument("lab-circle"));
  const value=graphReview(plot,1,color).value;
  if(value?.review.kind!=="parametric")throw Error("Expected editable parametric review");
  expect(value.review.draft).toMatchObject({xExpression:"cos(t)",yExpression:"sin(t)"});
  expect(adapter.exportReplay().transactions).toHaveLength(0);
  const original=insert(adapter,value.review.draft);
  expect(original.source.objects).toHaveLength(1);
  expect(adapter.undo()?.source.objects).toHaveLength(0);
  expect(adapter.redo()?.source.objects).toEqual(original.source.objects);
  const saved=adapter.exportReplay();
  expect(saved.transactions).toHaveLength(1);
  expect(saved.transactions[0]?.commands[0]).toMatchObject({origin:{sourceId:"kernel-lab"},
    diagnostics:{correlationId:value.jobId,details:{source:command,layer:1,iterator:"q",control:null}}});
  const restored=Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(saved))).document();
  expect(restored.identity.id).toBe(original.identity.id);
  const manual=insert(new Graph2DCommandAdapter(createEmptyGraph2DDocument("manual-circle")),
    graph2DAuthoringPresets.parametric.find(p=>p.id==="circle")!.draft());
  const gallery=createCurveAtlasPreset("circle",{a:1}).template;
  expect(new Set([restored,manual,gallery].map(g=>g.identity.id)).size).toBe(3);
  expect(inspect(restored)).toEqual(inspect(manual));
  expect(inspect(restored)).toEqual(inspect(gallery));
  expect(graphReview(plot,0,color).value?.review.kind).toBe("explicit");
});
it("GC-06 freezes a slider without capturing a variable and refuses unsupported layers",()=>{
  const plot=runGraphCommand("Manipulate[ParametricPlot[{a Cos[q],a Sin[q]},{q,0,2 Pi}],{a,1,3}]",2);
  const review=graphReview(plot,0,color).value?.review;
  if(review?.kind!=="parametric") throw Error("No review");
  expect(review.draft.labOrigin?.control).toEqual({name:"a",value:2});
  const adapter=new Graph2DCommandAdapter(createEmptyGraph2DDocument("fixed"));
  expect(()=>insert(adapter,{...review.draft,yExpression:"sin("})).toThrow();
  expect(adapter.exportReplay().transactions).toHaveLength(0);
  const doc=insert(adapter,review.draft);
  expect(doc.source.variables).toHaveLength(0);
  expect(doc.source.objects[0]).toMatchObject({xExpression:{source:"((2)*cos(t))"}});
  expect(graphReview(runGraphCommand("Graphics[Circle[]]"),0,color).error).toMatch(/Select/);
});
