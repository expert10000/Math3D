import {graphExamples,prepareNativeCurve,runGraphCommand,type NativeGraphLayer} from "@math3d/core";

function sweep(layer:NativeGraphLayer,grid:number[]){
  if(!("expressions" in layer))throw Error("Expected a curve layer.");
  const plan=prepareNativeCurve(layer);
  return grid.map(u=>{
    const {point,tangent}=plan.probe(layer.min+(layer.max-layer.min)*u);
    if(!point||!tangent)throw Error("Undefined graph fixture.");
    return {point,tangent};
  });
}
export function graphFixture(kind:"graphplots"|"graphcontrols"){
  const series:Record<string,number[]>={};
  const grid=kind==="graphplots"?Array.from({length:9},(_,i)=>i/8):[1,1.5,2,3,4];
  if(kind==="graphplots"){
    const commands=[graphExamples[0],graphExamples[1],"Plot[Log[z]-z^2,{z,1,3}]"];
    const rows=commands.flatMap(s=>runGraphCommand(s).layers).flatMap(l=>sweep(l,grid));
    series.position=rows.flatMap(r=>r.point);
    series.tangent=rows.flatMap(r=>r.tangent);
  }else{
    const source="Manipulate[Show[Plot[Sin[a x],{x,0,2 Pi}],ParametricPlot[{Cos[t],Sin[a t]},{t,0,2 Pi}]],{a,1,4}]";
    const rows=grid.flatMap(a=>runGraphCommand(source,a).layers.flatMap(l=>sweep(l,[0,1/8,1/3])));
    series.position=rows.flatMap(r=>r.point);
    series.tangent=rows.flatMap(r=>r.tangent);
    const overlay=runGraphCommand("Show["+graphExamples[2]+","+graphExamples[3]+"]");
    series.geometry=overlay.layers.flatMap((l):number[]=>{
      if(l.kind==="Circle")return [...l.center,l.radius];
      if("points" in l)return l.points.flat();
      throw Error("Expected a graphics primitive.");
    });
  }
  return {version:1,fixture:kind==="graphplots"?"curves/derivatives":"controls/overlay",
    basis:["x","y"],digits:15,grid,series};
}
