import {captureProjectResources,createMixedWorkspaceDocument,createMath3DProject,exportProjectPackage,
  mathResource,mathResourceReference,parseProjectPackage,readMathResource,structuralHash,
  createAtlasReference,createAtlasSurfaceDocument,sampleMathematicalSurfaceAtlas} from "@math3d/core";
import {sampleScientificComputationTorus} from "../journeys/scientificComputationTorus";
import {MeshDocumentAdapter} from "../mesh/meshDocumentAdapter";
import {computeMeshFaceComponents} from "../mesh/meshFaceComponents";
import {measureMeshShellVolumes} from "../mesh/meshShellVolumes";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

export function torusControl(R:number,r:number){
  const atlas=createAtlasReference("torus",{R,r});
  const surface=createAtlasSurfaceDocument(atlas);
  const grid=sampleMathematicalSurfaceAtlas(surface,17);
  if(grid.status!=="completed"||!grid.analytical.consistent||grid.analytical.compared!==289)
    throw Error("Incomplete Atlas curvature map.");
  const mesh=sampleScientificComputationTorus({major:R,minor:r,sampleCount:24});
  const {positions:p,indices:f}=mesh;
  if(!f)throw Error("Missing mesh triangles.");
  const shells=measureMeshShellVolumes(p,f,computeMeshFaceComponents(f,p.length/3));
  if(shells.length!==1||shells[0].signedVolume===null)throw Error("Expected one closed oriented torus.");
  const edges=new Set<number>(),vertices=p.length/3;
  let meshArea=0;
  for(let i=0;i<f.length;i+=3){
    for(let k=0;k<3;k++){
      const a=f[i+k],b=f[i+(k+1)%3];edges.add(Math.min(a,b)*vertices+Math.max(a,b));
    }
    const diff=(k:number)=>[0,1,2].map(j=>p[3*f[i+k]+j]-p[3*f[i]+j]);
    const [x,y,z]=diff(1),[u,v,w]=diff(2);
    meshArea+=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/2;
  }
  const chi=vertices-edges.size+f.length/3;
  const area=4*Math.PI**2*R*r,volume=2*Math.PI**2*R*r*r;
  const meshVolume=shells[0].signedVolume;
  const map=grid.samples.map(s=>({uv:s.point,K:s.values.K!,H:s.values.H!}));
  const checks={outer:Math.abs(map[0].K-1/(r*(R+r)))<1e-8,inner:Math.abs(map[8].K+1/(r*(R-r)))<1e-8,
    area:Math.abs(meshArea/area-1)<.02,volume:Math.abs(meshVolume/volume-1)<.02,topology:chi===0};
  const data={kind:"torus" as const,R,r,atlas,orientation:"outward Xu × Xv, II = n · Xij",map,
    area,meshArea,volume,meshVolume,topology:{vertices,edges:edges.size,faces:f.length/3,chi,genus:1-chi/2},checks};
  return {data,mesh,surface};
}

type Experiment={data:{kind:string};mesh:SurfaceMeshData;surface?:ReturnType<typeof createAtlasSurfaceDocument>};
export function geometrySnapshot({data,mesh,surface}:Experiment){
  const adapter=MeshDocumentAdapter.fromMesh(mesh),document=adapter.document();
  const entry=mathResource("math-output",{experiment:data,mesh:document.identity});
  const workspace=createMixedWorkspaceDocument({
    entries:[...(surface?[{module:"surface" as const,checkpoint:surface,expected:surface.identity,replay:null}]:[]),
      {module:"mesh",checkpoint:document,expected:document.identity,replay:null}],
    activeDocumentIds:[...(surface?[surface.identity.id]:[]),document.identity.id],
    artifacts:[entry.artifact],results:[],relations:[],committedSelection:null,constructions:[]});
  return {adapter,entry,project:createMath3DProject(workspace,{stableKey:entry.id,title:"Native geometry · "+data.kind})};
}
export function saveExperiment(study:Experiment){
  const {adapter,entry,project}=geometrySnapshot(study);
  return exportProjectPackage(project,captureProjectResources(project,item=>item.id===entry.id?entry.bytes:
    item.kind==="mesh-buffers"?adapter.resources.bytes(item.reference as never):null));
}
export function replayExperiment(raw:string){
  const {project,resources}=parseProjectPackage(raw);
  if(project.workspace.artifacts.length!==1)throw Error("Expected one study.");
  const ref=mathResourceReference(project.workspace.artifacts[0]);
  const {experiment:e}=readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!) as
    {experiment:ReturnType<typeof torusControl>["data"]|ReturnType<typeof movingSection>["data"]};
  const run=e.kind==="torus"?torusControl(e.R,e.r):e.kind==="section"?movingSection(e.plane.c,e.probe?.index??0):null;
  if(!run)throw Error("Unknown study.");
  if(structuralHash(geometrySnapshot(run).project)!==structuralHash(project))throw Error("Study replay mismatch.");
  return run;
}

/** One shared Cartesian frame for both projections. The state is exact in c,
 * while the retained indexed graph and its contours are sampled displays. */
export function movingSection(c:number,index=0){
  if(!Number.isFinite(c)||c< -4||c>8)throw Error("Choose a height from −4 to 8.");
  const radius=c>5?null:Math.sqrt(5-c);
  const kind=radius===null?"empty":radius===0?"point":"circle";
  const point=(angle:number)=>[radius!*Math.cos(angle),radius!*Math.sin(angle),c];
  const contour=Array.from({length:radius===null?0:radius===0?1:128},(_,i)=>point(i*Math.PI/64));
  if(!Number.isInteger(index)||index<0||index>=Math.max(1,contour.length))throw Error("Invalid section sample.");
  const probe=contour.length?{index,world:contour[index],xy:contour[index].slice(0,2)}:null;
  const data={probe,kind:"section" as const,source:"z = 5 − x² − y²",plane:{normal:[0,0,1],c},frame:"world XYZ",
    section:kind,radius,contour,area:radius===null?null:Math.PI*radius**2};
  const xyz:number[]=[],triangles:number[]=[];
  for(let j=0;j<=32;j++)for(let i=0;i<=32;i++){
    const x=(i-16)*3/16,y=(j-16)*3/16,a=33*j+i;
    xyz.push(x,y,5-x*x-y*y);
    if(i<32&&j<32)triangles.push(a,a+1,a+34,a,a+34,a+33);
  }
  const b=xyz.length/3;
  xyz.push(-3,-3,c,3,-3,c,3,3,c,-3,3,c);triangles.push(b,b+1,b+2,b,b+2,b+3);
  const mesh:SurfaceMeshData={positions:Float32Array.from(xyz),indices:Uint32Array.from(triangles),
    normals:null,label:"Paraboloid and z = "+c,source:{kind:"proceduralObjects"}};
  return {data,mesh};
}
