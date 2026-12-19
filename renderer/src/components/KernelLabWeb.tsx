import {useState} from "react";
import {KernelLabWorkspace} from "./KernelLabWorkspace";

export type WebLabTarget="density"|"spectral"|"architecture"|"fallback";

/** Avoid mounting the WebGL surface viewer for direct study links or on a graphics-less browser. */
export function webLabTarget():WebLabTarget|null{
  if(window.appRuntime||!/^https?:$/.test(location.protocol))return null;
  const target=new URLSearchParams(location.search).get("lab");
  if(target==="density"||target==="spectral"||target==="architecture")return target;
  try{
    const gl=document.createElement("canvas").getContext("webgl2");
    if(!gl)return "fallback";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }catch{return "fallback";}
}

export function KernelLabWeb({target}:{target:WebLabTarget}){
  const [architecture,showArchitecture]=useState(target==="architecture");
  const url=new URL(location.href);
  url.searchParams.delete("lab");
  return <main className="lab-web">
    <header>
      <strong>Math3D</strong>
      <span>{target==="fallback"?"WebGL 2 is unavailable. Kernel Lab and Architecture Explorer can run without the 3D viewer.":"Mathematical workspaces"}</span>
      <a href={url.href}>{target==="fallback"?"Retry full Math3D":"Open full Math3D"}</a>
    </header>
    <KernelLabWorkspace active={!architecture} architecture={architecture}
      initialView={target==="spectral"?"Spectral":target==="density"?"Density":"Calculate"}
      openHome={next=>showArchitecture(next==="architecture")} onExit={()=>showArchitecture(false)}/>
  </main>;
}
