import * as THREE from "three";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {geometryEvidenceFingerprint} from "./evidenceLayers";
import {REPORT_VIEW_LABELS,type GeometryReportFigure,type ReportObjectView} from "./reportFigures";
export type ReportImageObject={mesh:SurfaceMeshData;color?:number;hidden?:boolean};
export const reportViewDirection=(view:ReportObjectView)=>new THREE.Vector3(...({isometric:[1.35,1.15,1.7],front:[0,0,1],right:[1,0,0],top:[0,1,0]} as const)[view]).normalize();
export function reportImageBounds(mesh:SurfaceMeshData){
  const box=new THREE.Box3();
  for(let i=0;i<mesh.positions.length;i+=3){const p=new THREE.Vector3().fromArray(mesh.positions,i);if(!p.toArray().every(Number.isFinite))throw new Error("Non-finite display positions; image unavailable.");box.expandByPoint(p);}
  if(box.isEmpty())throw new Error("No display geometry available.");
  return{box,center:box.getCenter(new THREE.Vector3()),radius:Math.max(box.getSize(new THREE.Vector3()).length()/2,1e-4)};
}
export function reportObjectCamera(mesh:SurfaceMeshData,view:ReportObjectView,aspect=640/420){
  const {box,center,radius}=reportImageBounds(mesh),camera=new THREE.OrthographicCamera(-1,1,1,-1,.001*radius,10*radius);
  camera.up.set(...(view==="top"?[0,0,-1]:[0,1,0]) as [number,number,number]);
  camera.position.copy(reportViewDirection(view).multiplyScalar(radius*3));camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  let x=0,y=0;
  for(const a of [box.min.x,box.max.x])for(const b of [box.min.y,box.max.y])for(const c of [box.min.z,box.max.z]){
    const point=new THREE.Vector3(a,b,c).sub(center).applyMatrix4(camera.matrixWorldInverse);x=Math.max(x,Math.abs(point.x));y=Math.max(y,Math.abs(point.y));}
  const half=Math.max(y,x/aspect,radius*.02)*1.18;
  camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
  return{camera,center,radius};
}
export function encodeReportImage(canvas:HTMLCanvasElement){
  for(const quality of [.8,.65,.45]){const dataUrl=canvas.toDataURL("image/jpeg",quality);if(dataUrl.length<=128*1024)return dataUrl;}
  throw new Error("Image exceeds the report figure size budget.");
}
export async function compactReportViewerImage(dataUrl:string){
  const image=new Image();image.src=dataUrl;await image.decode();
  const scale=Math.min(1,900/image.width,600/image.height),canvas=document.createElement("canvas");canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
  const context=canvas.getContext("2d");if(!context)throw new Error("Image capture unavailable.");context.fillStyle="#eef3f8";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
  return{dataUrl:encodeReportImage(canvas),width:canvas.width,height:canvas.height};
}
export function renderReportObjectView(renderer:THREE.WebGLRenderer,object:ReportImageObject,source:{id:string;label:string;revision:number|null},view:ReportObjectView):GeometryReportFigure{
  const {mesh}=object;
  if(mesh.positions.length/3>250000||(mesh.indices?.length??mesh.positions.length)/3>300000)throw new Error("Image budget: use current viewer capture for this large object.");
  if(mesh.indices&&Array.from(mesh.indices).some(index=>!Number.isInteger(index)||index<0||index>=mesh.positions.length/3))throw new Error("Invalid display indices; object image unavailable.");
  const {camera,center}=reportObjectCamera(mesh,view),scene=new THREE.Scene(),geometry=new THREE.BufferGeometry();
  const positions=Float32Array.from(mesh.positions,(value,i)=>value-center.getComponent(i%3));geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  if(mesh.indices)geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices),1));geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:object.color??0x547ab2,roughness:.48,metalness:.08,side:THREE.DoubleSide});
  scene.add(new THREE.Mesh(geometry,material),new THREE.AmbientLight(0xffffff,1.3));
  for(const [position,intensity]of [[[3,-4,5],2.5],[[-4,-1,2],1.2],[[0,4,3],.8]] as const){const light=new THREE.DirectionalLight(0xffffff,intensity);light.position.set(position[0],position[1],position[2]);scene.add(light);}
  try{
    renderer.setPixelRatio(1);renderer.setSize(640,420,false);renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.autoClear=true;renderer.clippingPlanes=[];
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;renderer.setClearColor(0xeaf0f6,1);renderer.render(scene,camera);
    const fingerprint=geometryEvidenceFingerprint(mesh);
    return{id:`${source.id}:${source.revision}:${fingerprint}:${view}:${object.color??0x547ab2}`,sourceId:source.id,sourceLabel:source.label,sourceRevision:source.revision,fingerprint,
      view,createdAt:new Date().toISOString(),dataUrl:encodeReportImage(renderer.domElement),width:640,height:420,sourceRevisions:{[source.id]:source.revision},
      caption:`${REPORT_VIEW_LABELS[view]} · orthographic · world axes · isolated opaque display geometry; analysis overlays are captured separately.${object.hidden?" Hidden in the scene; shown here in isolation.":""}`};
  }finally{geometry.dispose();material.dispose();renderer.renderLists.dispose();}
}
