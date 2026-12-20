import type {ReactNode} from "react";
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

export function KernelLabWeb({target,children}:{target:WebLabTarget;children?:ReactNode}){
  const [architecture,showArchitecture]=useState(target==="architecture");
  const [graph,showGraph]=useState(target==="fallback"&&new URLSearchParams(location.search).get("lab")==="graph")
  const [visited,visit]=useState(graph)
  function openGraph(){visit(true);showGraph(true)}
  const url=new URL(location.href);
  url.searchParams.delete("lab");
  return <main className="lab-web">
    <header>
      <strong>Math3D</strong>
      <span>{target==="fallback"?"WebGL 2 is unavailable. Graph 2D and Kernel Lab are available. 3D views require WebGL 2.":"Mathematical workspaces"}</span>
      {target==="fallback"&&<><button aria-pressed={graph} onClick={openGraph}>Graph 2D</button>
      <button aria-pressed={!graph} onClick={()=>showGraph(false)}>Kernel Lab</button></>}
      <a href={url.href}>{target==="fallback"?"Retry full Math3D":"Open full Math3D"}</a>
    </header>
    {visited&&<div className="gux-host" hidden={!graph}>{children}</div>}
    <KernelLabWorkspace active={!graph&&!architecture} architecture={!graph&&architecture}
      initialView={target==="spectral"?"Spectral":target==="density"?"Density":"Calculate"}
      openHome={next=>showArchitecture(next==="architecture")} onExit={()=>showArchitecture(false)}/>
  </main>;
}
