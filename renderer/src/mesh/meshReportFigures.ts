import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshAnalysisResult } from "./analysisResultStore";
import type { MeshReportFigure } from "./meshReportBundle";
import type { MeshQualityReport } from "./meshQualityReport";
import type { MeshDifferentialGeometryResult } from "./meshDifferentialGeometry";

/** Fixed-camera scientific illustrations; viewport captures are separately labelled. */
export function createMeshReportFigures(mesh: SurfaceMeshData, sourceKey: string,
  results: MeshAnalysisResult[]): MeshReportFigure[] {
  if (typeof document === "undefined") return [];
  const count = mesh.positions.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) { const v = mesh.positions[3*i+j]; if (Number.isFinite(v)) { min[j] = Math.min(min[j],v); max[j] = Math.max(max[j],v); } }
  if (!min.every(Number.isFinite)) return [];
  const center = min.map((v,j) => (v+max[j])/2), radius = Math.max(1e-12, Math.hypot(...max.map((v,j)=>(v-min[j])/2)));
  const project = (point: number[]) => { const [x,y,z] = point.map((v,j)=>(v-center[j])/radius);
    return [360+240*(.707*x-.707*y),250+240*(.408*x+.408*y-.816*z),.577*(x+y+z)]; };
  const point = (index: number) => [mesh.positions[index*3],mesh.positions[index*3+1],mesh.positions[index*3+2]];
  const faceCount = Math.floor((mesh.indices?.length ?? count)/3), stride = Math.max(1,Math.ceil(faceCount/5000));
  const triangles: { ids:number[]; p:number[][]; depth:number }[] = [];
  for(let f=0;f<faceCount;f+=stride){const ids=[0,1,2].map(j=>mesh.indices?mesh.indices[f*3+j]:f*3+j);
    if(ids.some(i=>i<0||i>=count||!point(i).every(Number.isFinite)))continue;
    const p=ids.map(i=>project(point(i)));triangles.push({ids,p,depth:p.reduce((sum,v)=>sum+v[2],0)/3});}
  triangles.sort((a,b)=>a.depth-b.depth);
  const quality=results.find(r=>r.kind==="quality"&&r.state==="ready"&&r.payload) as MeshAnalysisResult<MeshQualityReport>|undefined;
  const curvature=results.find(r=>r.kind==="curvature"&&r.state==="ready"&&r.payload) as MeshAnalysisResult<MeshDifferentialGeometryResult>|undefined;
  let low=Infinity,high=-Infinity;
  if(curvature?.payload) for(let i=0;i<curvature.payload.K.length;i++){const value=curvature.payload.K[i];
    if(curvature.payload.validMask[i]&&Number.isFinite(value)){low=Math.min(low,value);high=Math.max(high,value);}}
  const color=(value:number)=>{const t=high>low?Math.max(0,Math.min(1,(value-low)/(high-low))):.5;
    return `rgb(${Math.round(35+210*t)},${Math.round(100+110*(1-Math.abs(2*t-1)))},${Math.round(235-200*t)})`;};
  const figures:MeshReportFigure[]=[];
  for(const kind of ["mesh",...(curvature&&Number.isFinite(low)?["curvature"]:[]),...(quality?["defects"]:[])] as const){
    const canvas=document.createElement("canvas");canvas.width=720;canvas.height=500;const ctx=canvas.getContext("2d");if(!ctx)continue;
    ctx.fillStyle="#f5f8fc";ctx.fillRect(0,0,720,500);
    for(const triangle of triangles){ctx.beginPath();triangle.p.forEach((v,j)=>j?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]));ctx.closePath();
      const values=triangle.ids.map(i=>curvature?.payload?.validMask[i]?curvature.payload.K[i]:NaN);
      ctx.fillStyle=kind==="curvature"?(values.every(Number.isFinite)?color(values.reduce((a,b)=>a+b,0)/3):"#b5bdc8")
        :`hsl(212 48% ${Math.max(28,Math.min(70,50+triangle.depth*16))}%)`;
      ctx.fill();ctx.strokeStyle="rgba(18,45,75,.16)";ctx.lineWidth=.4;ctx.stroke();}
    if(kind==="defects"&&quality?.payload){ctx.strokeStyle="#d92727";ctx.fillStyle="#d92727";ctx.lineWidth=2;
      for(const defect of [...quality.payload.defects.degenerateFaces,...quality.payload.defects.highAspectFaces]){
        const [x,y]=project([defect.centroid.x,defect.centroid.y,defect.centroid.z]);ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();}
      for(const edge of quality.payload.defects.nonManifoldEdges){const a=project([edge.pointA.x,edge.pointA.y,edge.pointA.z]),b=project([edge.pointB.x,edge.pointB.y,edge.pointB.z]);
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}}
    const caption=`Fixed isometric projection; ${triangles.length} of ${faceCount} triangle faces drawn${stride>1?" (sampled display only)":""}. `+
      (kind==="curvature"?`Gaussian curvature K, mesh units^-2; blue ${low.toPrecision(5)} to red ${high.toPrecision(5)}; unsupported faces grey. Values averaged at face vertices.`:
        kind==="defects"?"Red markers: recorded high-aspect or degenerate face centroids and non-manifold edges. Lists are bounded by the recorded quality settings; this is not a self-intersection map.":"Illustration of the represented mesh; quantitative statistics use all valid samples.");
    figures.push({id:`${sourceKey}:${kind}`,kind:kind as MeshReportFigure["kind"],sourceKey,title:kind==="curvature"?"Gaussian curvature map":kind==="defects"?"Recorded quality defects":"Mesh geometry",caption,
      resultVersion:kind==="curvature"?curvature?.resultVersion??null:kind==="defects"?quality?.resultVersion??null:null,dataUrl:canvas.toDataURL("image/png")});
  }
  return figures;
}
