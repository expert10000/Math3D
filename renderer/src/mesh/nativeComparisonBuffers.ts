import {BufferAttribute,BufferGeometry,Mesh,MeshStandardMaterial,type Intersection,type Raycaster} from "three";
import {acceleratedRaycast,MeshBVH,type SerializedBVH} from "three-mesh-bvh";
import {comparisonTierAt,exactComparisonGeometry,type ComparisonDisplay,type ComparisonTier} from "./comparisonDisplayModel";

type Exact = BufferGeometry & {boundsTree?:MeshBVH};
type DisplayMesh = Mesh<BufferGeometry,MeshStandardMaterial>;
type Tier = ReturnType<typeof comparisonTierAt>;

function tierGeometry(tier:ComparisonTier) {
  const geometry=exactComparisonGeometry(tier);
  geometry.setAttribute("normal",new BufferAttribute(tier.normals,3));
  return geometry;
}
export function attachNativeComparison(mesh:DisplayMesh, display:ComparisonDisplay, wireframe:boolean) {
  const full=mesh.geometry as Exact;
  const requestedFlat=mesh.material.flatShading;
  // Use geometric shader normals until the worker supplies the exact normal
  // attribute. Attaching it does not replace the position or index buffers.
  if(!full.hasAttribute("normal"))mesh.material.flatShading=true;
  const exactPick=new Mesh(full,mesh.material);
  const resources:Partial<Record<Exclude<Tier,"full">,BufferGeometry>>={};
  let active:Tier="full";
  let pointer=false;
  const large=full.index!.count/3>50_000;
  // The BVH uses an indirect index. All hit face indices belong to the immutable source.
  mesh.raycast=(raycaster:Raycaster,hits:Intersection[])=>{
    if(!full.boundsTree && large && !display.error)return;
    exactPick.matrixWorld.copy(mesh.matrixWorld);
    exactPick.userData=mesh.userData;
    const query=raycaster as Raycaster & {firstHitOnly?:boolean};
    const previous=query.firstHitOnly;
    query.firstHitOnly=true;
    try {acceleratedRaycast.call(exactPick,query,hits);}
    finally {query.firstHitOnly=previous;}
  };
  return {
    display,
    active:()=>active,
    ready:()=>!!full.boundsTree || !large,
    moved(now:number){display.motion.until=now+650;},
    begin(now:number){
      if(!pointer){pointer=true;display.motion.pointer++;}
      display.motion.until=now+650;
    },
    end(now:number){
      if(pointer){pointer=false;display.motion.pointer--;}
      display.motion.until=now+650;
    },
    update(now:number) {
      let changed=false;
      if(display.tree && !full.boundsTree){
        const serialized={...display.tree,index:full.index!.array} as SerializedBVH;
        full.boundsTree=MeshBVH.deserialize(serialized,full,{setIndex:false});
        if(display.normals && !full.hasAttribute("normal")){
          full.setAttribute("normal",new BufferAttribute(display.normals,3));
          changed=true;
        }
      }
      const next=comparisonTierAt(display,now);
      if(active!==next){
        if(next==="full")mesh.geometry=full;
        else mesh.geometry=resources[next] ??= tierGeometry(display[next]!);
        active=next;
        changed=true;
      }
      const edges=next==="full" && wireframe;
      const flat=requestedFlat || !mesh.geometry.hasAttribute("normal");
      if(mesh.material.wireframe!==edges || mesh.material.flatShading!==flat){
        mesh.material.wireframe=edges;
        mesh.material.flatShading=flat;
        mesh.material.needsUpdate=true;
        changed=true;
      }
      return changed;
    },
    dispose(){
      if(pointer){pointer=false;display.motion.pointer--;}
      for(const geometry of Object.values(resources))geometry.dispose();
      full.dispose();
      full.boundsTree=undefined;
    },
  };
}
export type NativeComparisonBinding=ReturnType<typeof attachNativeComparison>;
export function nativeComparisonOf(mesh: {userData:Record<string,unknown>}|null|undefined) {
  return mesh?.userData.comparison as NativeComparisonBinding|undefined;
}
