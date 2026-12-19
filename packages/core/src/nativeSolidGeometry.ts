import type {GeometryObject,GeometryObjectTransform} from "./sceneObjects";
import {runSolidCommand,type NativeSolid,type NativeSolidScene,type SolidPoint} from "./nativeSolidCommands";
import {solidMeshData} from "./nativeSolidMesh";

type Primitive="sphere"|"box"|"cylinder"|"cone";
type Factory=(type:Primitive,id:string)=>GeometryObject;
function transform(s:NativeSolid):GeometryObjectTransform{
  // Math3D stores degrees in Three.js XYZ order. Frame vectors are columns.
  const [a,b,c]=s.axes,deg=180/Math.PI,[x,y,z]=s.center;
  const regular=Math.hypot(c[1],c[2])>1e-12;
  return {position:{x,y,z},scale:{x:1,y:1,z:1},rotation:{
    x:deg*(regular?Math.atan2(-c[1],c[2]):Math.atan2(b[2],b[1])),
    y:deg*Math.atan2(c[0],Math.hypot(c[1],c[2])),
    z:regular?deg*Math.atan2(-b[0],a[0]):0
  }};
}
function parameters(s:NativeSolid):{type:Primitive;params:GeometryObject["params"]}|null{
  const [width,height,depth]=s.size,radius=width/2;
  switch(s.shape){
    case "Sphere":return {type:"sphere",params:{radius}};
    case "Cuboid":return {type:"box",params:{width,height,depth}};
    case "Cylinder":return {type:"cylinder",params:{radiusTop:radius,radiusBottom:radius,height}};
    case "Cone":return {type:"cone",params:{radius,height}};
    default:return null;
  }
}

/** Build the entire batch before making any changes to the project. */
export function solidGeometryBatch(scene:NativeSolidScene,create:Factory,makeId:()=>string){
  type Detached=Omit<GeometryObject,"params"|"type">&{mesh:ReturnType<typeof solidMeshData>};
  return scene.objects.map((s):GeometryObject|Detached=>{
    const id=makeId(),recipe=parameters(s);
    const material={...(s.color?{color:parseInt(s.color.slice(1),16)}:{}),...(s.opacity!==undefined?{opacity:s.opacity}:{})};
    if(recipe){
      const obj=create(recipe.type,id);
      return {...obj,transform:transform(s),params:{...obj.params,...recipe.params},material:{...obj.material,...material}};
    }
    return {id,name:s.shape,visible:true,material,mesh:solidMeshData([s]),
      transform:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}};
  });
}

// Render editable decimal literals even when JS would choose exponential notation.
function decimal(x:number){
  if(!Number.isFinite(x))throw Error("Non-finite geometry.");
  const [mantissa,exp]=Math.abs(x).toString().split("e");
  if(!exp)return String(x);
  const digits=mantissa.replace(".",""),i=1+Number(exp);
  return (x<0?"-":"")+(i<=0?"0."+"0".repeat(-i)+digits:i>=digits.length?digits.padEnd(i,"0"):digits.slice(0,i)+"."+digits.slice(i));
}
const vector=(p:SolidPoint)=>"{"+p.map(decimal).join(",")+"}";

/** Reconstruct from current inspector values, including objects from the gallery.
 * Avoid lossy conversion of frusta, ellipsoids and open surfaces. */
export function geometrySolidCommand(obj:GeometryObject):string|null{
  const {position:p,rotation:r,scale:s}=obj.transform;
  const center:SolidPoint=[p.x,p.y,p.z],params=obj.params;
  if(Math.min(s.x,s.y,s.z)<=0)return null;
  if(obj.type==="sphere"){
    if(s.x!==s.y||s.x!==s.z)return null;
    return "Sphere["+vector(center)+","+decimal(Number(params.radius)*s.x)+"]";
  }
  let command:string;
  if(obj.type==="box"){
    const half=[Number(params.width)*s.x/2,Number(params.height)*s.y/2,Number(params.depth)*s.z/2];
    command="Cuboid["+vector(center.map((x,i)=>x-half[i]) as SolidPoint)+","+vector(center.map((x,i)=>x+half[i]) as SolidPoint)+"]";
  }else if(obj.type==="cone"||obj.type==="cylinder"){
    if(s.x!==s.z||params.openEnded||(obj.type==="cylinder"&&params.radiusTop!==params.radiusBottom))return null;
    const h=Number(params.height)*s.y/2,radius=Number(obj.type==="cone"?params.radius:params.radiusTop)*s.x;
    command=(obj.type==="cone"?"Cone":"Cylinder")+"[{"+vector([p.x,p.y-h,p.z])+","+vector([p.x,p.y+h,p.z])+"},"+decimal(radius)+"]";
  }else return null;
  for(const [angle,axis] of [[r.z,"{0,0,1}"],[r.y,"{0,1,0}"],[r.x,"{1,0,0}"]] as const)
    if(angle)command="Rotate["+command+","+decimal(angle)+" Pi/180,"+axis+","+vector(center)+"]";
  return command;
}
export function geometrySolidEdit(obj:GeometryObject,source:string){
  const scene=runSolidCommand(source),s=scene.objects[0],recipe=parameters(s);
  if(scene.control||scene.objects.length!==1||!recipe||recipe.type!==obj.type||s.color||s.opacity!==undefined)
    throw Error("Use one primitive of the same type. Edit appearance separately.");
  return {params:{...obj.params,...recipe.params},transform:transform(s)};
}
