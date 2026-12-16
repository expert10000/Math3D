import {useEffect,useRef,useState} from "react";
import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {acquireViewerRenderer,releaseViewerRenderer,setViewerRendererSize,setViewerRendererPixelRatio} from "./viewerRendererPool";
import {disposeOrbitControls} from "../utils/disposeOrbitControls";
import type {AdaptiveMask} from "../surfaceAnalysis/atlasImplicitMesh";
import type {AtlasCurvatureSample} from "../surfaceAnalysis/atlasSurfaceStudy";
import type {AtlasPoint3,ImplicitBox} from "@math3d/core";
type Props={positions:Float32Array;indices:Uint32Array;bounds:ImplicitBox;masks:readonly AdaptiveMask[];branchIds?:Uint32Array;onProbe:(point:AtlasPoint3,label:string)=>void;field?:readonly AtlasCurvatureSample[];fieldMode?:"mean"|"gaussian"|"directions";path?:readonly AtlasPoint3[]};
const colors=[0x72aee6,0x45bba5,0xb38dea,0xe3aa63,0x75b879,0xdb80a7,0x8db6ce];
const maskColor=(reason:AdaptiveMask["reason"])=>reason==="possible-critical"?0xf59e0b:reason==="domain-risk"?0xef4444:0xd946ef;
function disposeOverlay(group:THREE.Group){for(const child of [...group.children]){const obj=child as THREE.Mesh;obj.geometry?.dispose();(obj.material as THREE.Material|undefined)?.dispose();group.remove(child);}}
/** Opt-in interactive native mesh view. Markers are candidates, not point singularity certificates. */
export default function AtlasImplicit3D({positions,indices,bounds,masks,branchIds,onProbe,field,fieldMode,path}:Props){
  const host=useRef<HTMLDivElement>(null),callback=useRef(onProbe),overlayRef=useRef<{group:THREE.Group;render:()=>void;span:number}|undefined>(undefined),[error,setError]=useState("");
  useEffect(()=>{callback.current=onProbe;},[onProbe]);
  useEffect(()=>{
    const element=host.current;if(!element)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=acquireViewerRenderer(true);}catch(e){setError("WebGL unavailable. Use the projected preview.");return;}
    setError("");
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x17202b);
    const center=new THREE.Vector3((bounds[0]+bounds[1])/2,(bounds[2]+bounds[3])/2,(bounds[4]+bounds[5])/2),
      span=Math.max(bounds[1]-bounds[0],bounds[3]-bounds[2],bounds[5]-bounds[4]);
    const camera=new THREE.PerspectiveCamera(42,1,Math.max(span*.001,1e-8),span*20);
    camera.up.set(0,0,1);camera.position.copy(center).add(new THREE.Vector3(1.45,1.3,1.05).multiplyScalar(span));
    const canvas=renderer.domElement;canvas.setAttribute("aria-label","Interactive 3D implicit mesh");canvas.tabIndex=0;
    element.appendChild(canvas);
    const controls=new OrbitControls(camera,canvas);controls.target.copy(center);controls.enableDamping=false;controls.update();
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));
    const rgb=new Float32Array(positions.length);
    for(let i=0;i<indices.length;i+=3){
      const id=branchIds?.[i/3]??1,c=new THREE.Color(colors[(Math.max(1,id)-1)%colors.length]!);
      for(let j=0;j<3;j++){const v=indices[i+j]!;rgb[3*v]=c.r;rgb[3*v+1]=c.g;rgb[3*v+2]=c.b;}
    }
    geometry.setAttribute("color",new THREE.BufferAttribute(rgb,3));geometry.computeVertexNormals();
    const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.65});
    const mesh=new THREE.Mesh(geometry,material);scene.add(mesh);
    const markerGeometry=new THREE.BufferGeometry(),markerPositions=new Float32Array(masks.length*3),markerColors=new Float32Array(masks.length*3);
    masks.forEach((m,i)=>{markerPositions.set(m.center,3*i);const c=new THREE.Color(maskColor(m.reason));markerColors.set([c.r,c.g,c.b],3*i);});
    markerGeometry.setAttribute("position",new THREE.BufferAttribute(markerPositions,3));markerGeometry.setAttribute("color",new THREE.BufferAttribute(markerColors,3));
    const markerMaterial=new THREE.PointsMaterial({vertexColors:true,size:7,sizeAttenuation:false,depthTest:false});
    const markers=new THREE.Points(markerGeometry,markerMaterial);markers.renderOrder=10;scene.add(markers);
    const group=new THREE.Group();scene.add(group);
    scene.add(new THREE.HemisphereLight(0xffffff,0x555d70,2));
    const light=new THREE.DirectionalLight(0xffffff,2);light.position.copy(camera.position);scene.add(light);
    const render=()=>{light.position.copy(camera.position);renderer.render(scene,camera);};
    overlayRef.current={group,render,span};
    const resize=()=>{const w=Math.max(160,element.clientWidth),h=Math.max(220,element.clientHeight);setViewerRendererPixelRatio(renderer,Math.min(window.devicePixelRatio||1,2));setViewerRendererSize(renderer,w,h);camera.aspect=w/h;camera.updateProjectionMatrix();render();};
    controls.addEventListener("change",render);const observer=new ResizeObserver(resize);observer.observe(element);resize();
    let down:[number,number]|null=null;
    const onDown=(e:PointerEvent)=>{down=[e.clientX,e.clientY];};
    const onUp=(e:PointerEvent)=>{
      if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5){down=null;return;}down=null;
      const rect=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.params.Points={threshold:span*.017};
      ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1),camera);
      const mark=ray.intersectObject(markers)[0];
      if(mark?.index!==undefined){const m=masks[mark.index];if(m){callback.current(m.center,m.reason+" cell center");return;}}
      const hit=ray.intersectObject(mesh)[0];if(hit)callback.current([hit.point.x,hit.point.y,hit.point.z],"Mesh sample");
    };
    canvas.addEventListener("pointerdown",onDown);canvas.addEventListener("pointerup",onUp);
    return ()=>{overlayRef.current=undefined;disposeOverlay(group);observer.disconnect();canvas.removeEventListener("pointerdown",onDown);canvas.removeEventListener("pointerup",onUp);controls.removeEventListener("change",render);disposeOrbitControls(controls);geometry.dispose();material.dispose();markerGeometry.dispose();markerMaterial.dispose();canvas.removeAttribute("aria-label");canvas.removeAttribute("tabindex");releaseViewerRenderer(renderer);};
  },[positions,indices,bounds,masks,branchIds]);
  useEffect(()=>{
    const current=overlayRef.current;if(!current)return;const {group,span,render}=current;disposeOverlay(group);
    if(field?.length&&fieldMode){
      if(fieldMode==="directions"){
        const lines:number[] = [],rgb:number[]=[];
        for(const sample of field)sample.directions?.forEach((d,i)=>{const c=new THREE.Color(i?0xf8c66b:0x58ccdc);for(const sign of [-1,1]){lines.push(...sample.point.map((v,j)=>v+sign*d[j]!*span*.017));rgb.push(c.r,c.g,c.b);}});
        const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(lines,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
        group.add(new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,depthTest:false})));
      }else{
        const vals=field.map(s=>s[fieldMode]),max=Math.max(...vals.map(Math.abs),1e-12),positions=field.flatMap(s=>[...s.point]),rgb=vals.flatMap(v=>{const c=new THREE.Color().setHSL(.6*(1-(v/max+1)/2),.9,.55);return [c.r,c.g,c.b];});
        const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
        group.add(new THREE.Points(geo,new THREE.PointsMaterial({vertexColors:true,size:6,sizeAttenuation:false,depthTest:false})));
      }
    }
    if(path&&path.length>1){const geo=new THREE.BufferGeometry().setFromPoints(path.map(p=>new THREE.Vector3(...p)));group.add(new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xffffff,depthTest:false})));}
    render();return ()=>{disposeOverlay(group);};
  },[positions,indices,bounds,masks,branchIds,field,fieldMode,path]);
  return <><div ref={host} className="atlas-implicit-3d" aria-label="3D singularity viewer"/>{error&&<p role="alert">{error}</p>}</>;
}
