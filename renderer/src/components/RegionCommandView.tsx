import {useMemo} from "react";
import {applyGraph2DAuthoring,createEmptyGraph2DDocument,createGraph2DDocument,graphImplicitComponents,
  structuralHash,type NativeGraphRegion} from "@math3d/core";
import {stageLabDraft} from "../kernel/labDraft";

export function RegionCommandView({result,onGraph}:{result:NativeGraphRegion;onGraph?:()=>void}){
  const {review,source}=result;
  const formula=review.kind==="polar"?review.draft.rExpression:review.draft.expression;
  const contours=useMemo(()=>{
    if(review.kind!=="implicit")return;
    const scene=applyGraph2DAuthoring(createEmptyGraph2DDocument(source),{type:"create-implicit",draft:review.draft});
    const {domain:x,yDomain:y}=review.draft;
    const graph=createGraph2DDocument({...scene,stableKey:source,display:{...scene.display,
      viewport:{xMin:x.min,xMax:x.max,yMin:y.min,yMax:y.max,aspect:"free"}}});
    const object=graph.source.objects[0];
    if(object.kind==="implicit")return graphImplicitComponents(graph,object);
  },[review,source]);
  return <section aria-label="Graph command review">
    <p>{review.kind==="polar"?"r(theta) = "+formula:review.equation.lhs+" = "+review.equation.level}</p>
    {contours&&<p>{contours.reason||contours.components.length+" component(s)"} · {contours.components.filter(c=>c.clipped).length} clipped · {contours.unresolvedCells} unresolved cells</p>}
    {onGraph&&<button type="button" onClick={()=>{
      stageLabDraft("graph",{review,formula,jobId:structuralHash(source)});onGraph();
    }}>Review in Graph</button>}
  </section>;
}
