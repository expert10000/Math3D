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
function snapshot({data,mesh,surface}:Experiment){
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
  const {adapter,entry,project}=snapshot(study);
  return exportProjectPackage(project,captureProjectResources(project,item=>item.id===entry.id?entry.bytes:
    item.kind==="mesh-buffers"?adapter.resources.bytes(item.reference as never):null));
}
export function replayExperiment(raw:string){
  const {project,resources}=parseProjectPackage(raw);
  if(project.workspace.artifacts.length!==1)throw Error("Expected one study.");
  const ref=mathResourceReference(project.workspace.artifacts[0]);
  const {experiment:e}=readMathResource(ref,resources.bytes({kind:"math-study",id:ref.id})!) as
    {experiment:ReturnType<typeof torusControl>["data"]};
  if(e.kind!=="torus")throw Error("Unknown study.");
  const run=torusControl(e.R,e.r);
  if(structuralHash(snapshot(run).project)!==structuralHash(project))throw Error("Study replay mismatch.");
  return run;
}
