import {integrateEmbedded,parseMathematicalExpression,structuralHash} from "@math3d/core";
import {meshReferenceFixture} from "../mesh/meshReportVerification";
import {computeMeshFaceComponents} from "../mesh/meshFaceComponents";
import {measureMeshShellVolumes} from "../mesh/meshShellVolumes";

// Triples represent (numerator / denominator) π^power. Accept only the reviewed shapes.
const profile={version:1,provider:"wolfram",unit:"m^3",sphere:{radius:2,volume:[32,3,1]},
  torus:{major:2,minor:.5,volume:[1,1,2]}};
export function compareWolframSolids(raw:unknown){
  if(structuralHash(raw)!==structuralHash(profile))throw Error("Unreviewed solid or incorrect exact measure.");
  function compare(shape:"sphere"|"torus"){
    const sphere=shape==="sphere",[n,d,power]=profile[shape].volume;
    const exact=n*Math.PI**power/d;
    // Sphere disks at height x. For the torus substitute height = sin(x)/2
    // in the horizontal annulus integral, giving 2π cos²(x) dx.
    const parsed=parseMathematicalExpression(sphere?"4-x^2":"2*cos(x)^2",[{id:"x",name:"x"}]);
    if(!parsed.ok)throw Error(parsed.diagnostic.message);
    const bound=sphere?2:Math.PI/2;
    const result=integrateEmbedded({expression:parsed.ast,variable:"x",lower:-bound,upper:bound});
    if(result.status!=="converged"||result.estimate===null)throw Error("Unresolved cross-section integral.");
    const native=Math.PI*result.estimate;
    if(!(Math.abs(native-exact)<=1e-9))throw Error("Native cross-sections disagree with Wolfram.");
    const meshes=[1,2,3].map(level=>{
      const mesh=meshReferenceFixture(shape,level),indices=mesh.indices;
      if(!indices)throw Error("Indexed triangles required for shell measurement.");
      const positions=sphere?mesh.positions.map(v=>2*v):mesh.positions;
      const shells=measureMeshShellVolumes(positions,indices,computeMeshFaceComponents(indices,positions.length/3));
      const volume=shells[0]?.signedVolume;
      if(shells.length!==1||volume==null||!(volume>0))throw Error("Expected one closed outward shell.");
      const error=Math.abs(volume-exact);
      return {level,vertices:positions.length/3,faces:indices.length/3,volume,error,relativeError:error/exact};
    });
    if(meshes[2].relativeError>.01||meshes.some((m,i)=>i>0&&!(m.error<meshes[i-1].error)))
      throw Error("Mesh volume failed refinement.");
    return {shape,unit:profile.unit,exact:sphere?"32π/3":"π²",native,absoluteError:Math.abs(native-exact),meshes};
  }
  return {wire:profile,sphere:compare("sphere"),torus:compare("torus")};
}
