import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport, graphReportSingularityEvents,
  inspectGraphReportSingularity, type GraphReportSettings } from "@math3d/core";
import { GraphReportPlotOverlay, type GraphReportPlotLocation } from "./GraphReportPlotOverlay";
const settings: GraphReportSettings={min:-2,max:2,tolerance:1e-6,maxEvaluations:12000,fixedX:0,secondObjectId:"",parameter:"",parameterMin:-1,parameterMax:1,samples:3};
function fixture(xExpression:string,yExpression:string,kind:string){
 const document=createGraph2DDocument({...applyGraph2DAuthoring(createEmptyGraph2DDocument("overlay"),{type:"create-parametric",draft:{label:"Curve",xExpression,yExpression,domain:{min:-2,max:2,includeMin:true,includeMax:true},style:{color:"#2563eb",lineWidth:2,lineStyle:"solid",visible:true}}}),stableKey:"overlay"});
 const result=computeGraphReport(document,document.source.objects[0]!.id,"parametric-singularities",settings);
 const index=graphReportSingularityEvents(document,result).findIndex(e=>e.kind===kind);
 const event=graphReportSingularityEvents(document,result)[index]!,inspection=inspectGraphReportSingularity(document,result,event.id)!;
 const location:GraphReportPlotLocation={source:result.source,method:result.method,target:result.targets[index]!,segments:result.segments,singularity:{result,inspection}};
 return {document,location};
}
const render=(f:ReturnType<typeof fixture>)=>renderToStaticMarkup(<GraphReportPlotOverlay document={f.document} location={f.location} size={{width:500,height:400}} viewport={{xMin:-3,xMax:3,yMin:-3,yMax:3,aspect:"free"}} onDismiss={()=>{}}/>);
it("renders an accessible cusp marker and limiting tangent without pretending curvature is defined",()=>{
 const f=fixture("t^2","t^3","ordinary-cusp"),html=render(f);
 expect(html).toContain('data-kind="ordinary-cusp"');expect(html).toContain('role="button"');expect(html).toContain('tabindex="0"');
 expect(html).toContain('<title>ordinary-cusp');expect(html).toContain('data-tangent-kind="limiting"');expect(html).toContain("curvature Unavailable");
 expect(render({...f,document:{...f.document,display:{...f.document.display,objects:f.document.display.objects.map(o=>({...o,visible:false}))}}})).toBe("");
});
it("draws two sampled retrace branches with direction arrows and candidate notice",()=>{
 const html=render(fixture("t^2","0","retraced-segment"));
 expect(html).toContain('data-branch="1"');expect(html).toContain('data-branch="2"');expect(html).toContain("opposite traversal");
 expect(html).toContain("Not a certified overlap");expect(html).toContain('marker-end="url(#singularity-arrow-1)"');
});
