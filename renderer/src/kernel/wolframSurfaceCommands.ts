import {createAtlasReference,createAtlasSurfaceDocument,nativeTorusPlot,prepareNativeSurface,
  runSurfaceCommand,surfaceExamples,type SurfaceDocument} from "@math3d/core";

const command=(source:string)=>{
  const result=runSurfaceCommand(source);
  if(typeof result==="number"||Array.isArray(result))throw Error("Expected an analytic chart.");
  return result.document;
};
const finite=(v:number|null)=>{
  if(v===null||!Number.isFinite(v))throw Error("Unresolved surface fixture.");
  return v;
};

export function surfaceFixture(kind:"surfaceplots"|"surfaceatlas"){
  const grid=[0,1/8,1/4,1/2,3/4,7/8,1];
  function sweep(document:SurfaceDocument){
    const plan=prepareNativeSurface(document);
    return grid.map(t=>{
      const [u,v]=plan.axes.map(({min,max},i)=>min+(max-min)*(i?t:1/8+t/2));
      const p=plan.probe([u,v]);
      if(!p.position||!p.normal||p.regularity!=="regular")throw Error("Invalid surface fixture.");
      return {position:p.position,normal:p.normal,
        geometry:[p.area,p.K,p.H].map(finite),principal:[p.k1,p.k2].map(finite)};
    });
  }
  const series:Record<string,number[]>={};
  if(kind==="surfaceplots"){
    const rows=surfaceExamples.flatMap(s=>sweep(command(s)));
    series.position=rows.flatMap(r=>r.position);
    series.normal=rows.flatMap(r=>r.normal);
    series.geometry=rows.flatMap(r=>r.geometry);
  }else{
    const torus=[[3,1],[5,2],[2,.5]].map(([R,r])=>nativeTorusPlot(R,r));
    const atlas=[...torus.map(t=>t.document),createAtlasSurfaceDocument(createAtlasReference("catenoid",{a:1}))];
    const typed=[...torus.map(t=>command(t.source)),command(surfaceExamples[1])];
    for(const [name,documents] of [["atlas",atlas],["typed",typed]] as const){
      series[name]=documents.flatMap(sweep).flatMap(r=>[...r.geometry,...r.principal]);
    }
  }
  return {version:1,fixture:kind==="surfaceplots"?"charts/derivatives":"atlas/radii",basis:["x","y","z"],digits:15,grid,series};
}
