import {expect,it} from "vitest";
import {createGraph2DDocument,parseGraph2DExpression,traceImplicitComponents,graphImplicitComponents,
  promoteGraph2DToCurve,regenerateGraph2DPromotion,serializeCurveDocument,parseCurveDocument,evaluateGraph2DPromotionGeometry} from "@math3d/core";
import {curveAtlasRegistry} from "../../../packages/core/src/atlas/atlasRegistry";
import {createCurveAtlasPreset} from "../../../packages/core/src/atlas/atlasDocuments";

function implicitGraph(source:string,extent:number) {
  const parsed=parseGraph2DExpression(source,["x","y"]);
  if(!parsed.ok)throw Error(parsed.diagnostics[0]?.message);
  const domain={min:-3,max:3,includeMin:true,includeMax:true};
  const object={id:"f",kind:"implicit" as const,label:"f",expression:{source,variable:"xy" as const,ast:parsed.ast},domain,yDomain:domain};
  const viewport={xMin:-extent,xMax:extent,yMin:-extent,yMax:extent,aspect:"equal" as const};
  const policy={maxSamples:60000,maxDepth:8,tolerancePx:.75};
  const base=createGraph2DDocument({stableKey:"iso",source:{objects:[object],variables:[],assumptions:[]}});
  const graph={...base,display:{...base.display,viewport,sampling:policy}};
  return {graph,object};
}

function trace(source:string,size=501,extent=2) {
  const {graph,object}=implicitGraph(source,extent);
  return traceImplicitComponents({object,width:size,height:size,viewport:graph.display.viewport,policy:graph.display.sampling});
}
it("GC-09 corrects the regular circle and improves polygonal length with refinement",()=>{
  const errors=[301,767].map(n=>{
    const {components}=trace("x^2+y^2-1",n);
    expect(components).toHaveLength(1);
    expect(components[0]!.closed).toBe(true);
    for(const [x,y] of components[0]!.points)expect(Math.abs(x*x+y*y-1)).toBeLessThan(1e-6);
    return Math.abs(components[0]!.length-2*Math.PI);
  });
  expect(errors[1]).toBeLessThan(errors[0]!);
});
const rings="(x^2+y^2-1)*(x^2+y^2-4)";
it.each([0,1])("GC-09 preserves or invalidates the selected walk of ring %i",index=>{
  const {graph,object}=implicitGraph(rings,2.5);
  const {components}=graphImplicitComponents(graph,object);
  expect(components).toHaveLength(2);
  const component=components[index]!;
  const promotion=promoteGraph2DToCurve(graph,"f",{key:component.key,reverse:true,start:1,end:8});
  const saved=parseCurveDocument(serializeCurveDocument(promotion.document));
  expect(saved.source.definition.points?.[0]).toEqual(component.points[8]);
  expect(evaluateGraph2DPromotionGeometry(saved).positions).toHaveLength(24);
  expect(regenerateGraph2DPromotion(promotion,graph,"replace").document.source).toEqual(saved.source);
  const clipped=implicitGraph(rings,1.7).graph;
  expect(()=>regenerateGraph2DPromotion(promotion,clipped,"replace")).toThrow(/Select/);
});
it("GC-09 separates clipped ring segments and reports an empty region",()=>{
  expect(trace(rings,768,1.7).components.filter(c=>c.clipped)).toHaveLength(4);
  expect(trace("x^2+y^2+1").reason).toMatch(/No component/);
});
it.each([501,768])("GC-09 stops at crossings at %i pixels",size=>{
  const parts=trace("x*y",size).components;
  expect(parts.length).toBeGreaterThan(0);
  for(const c of parts)expect(c.points.every(([x])=>Math.abs(x)<1e-7)||c.points.every(([,y])=>Math.abs(y)<1e-7)).toBe(true);
});

// Give each branch its own diagnostic and the normal Vitest time budget.
const implicitCases=curveAtlasRegistry.entries.flatMap(entry=>{
  const graph=createCurveAtlasPreset(entry.id).template;
  return graph.source.objects.flatMap(object=>object.kind==="implicit"?[{id:entry.id,graph,object}]:[]);
});
it("GC-09 covers every implicit Atlas branch",()=>expect(implicitCases).toHaveLength(15));
for(const {id,graph,object} of implicitCases){
  it("GC-09 traces "+id+" / "+object.id,()=>{
    const {components,stops,unresolvedCells,reason}=graphImplicitComponents(graph,object);
    expect({walks:components.length,stops,unresolvedCells,reason}).toMatchSnapshot();
    if(components.length){
      const selected=promoteGraph2DToCurve(graph,object.id,{key:components[0]!.key});
      expect(selected.document.source.definition.points?.length).toBeGreaterThan(1);
    }else expect(reason).toBeTruthy();
  });
}
