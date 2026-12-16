import React,{useState} from "react";
import type { ArchitectureCapability, AtlasSurfaceReference } from "@math3d/core";
import type { Workbook } from "@math3d/workbook";
import { NativeSurfaceAtlasPanel } from "./NativeSurfaceAtlasPanel";
import { architectureTheoryTopics, architectureAtlasLaunchLink, architectureAtlasPublicLink } from "./architectureTheory";
import { runArchitectureIntrinsicSphere } from "./architectureIntrinsicExample";
import { workbookFromAtlasGrid, workbookFromIntrinsicSphere } from "./architectureWorkbook";

export function ArchitectureTheoryExplorer({capability,initialAtlas,onOpenWorkbook}:{capability:ArchitectureCapability;initialAtlas?:AtlasSurfaceReference;onOpenWorkbook?:(workbook:Workbook)=>void}){
  const topics=architectureTheoryTopics(capability);
  const [message,setMessage]=useState("");
  const [launch,setLaunch]=useState<string|null>(null);
  const [intrinsic,setIntrinsic]=useState<ReturnType<typeof runArchitectureIntrinsicSphere>|null>(null);
  return <section aria-label="Theory and native Atlas" data-testid="architecture-theory">
    <h4>Mathematical theory</h4>
    {topics.length?topics.map(t=><section className="architecture-source-reference" key={t.path}>
      <strong>{t.title}</strong><p>{t.definition}</p><small>{t.assumptions}</small>
      <a href={t.href} target="_blank" rel="noreferrer">Read Surface Handbook</a><small>Local summary works offline · {t.path}</small>
    </section>):<p>No reviewed handbook topic for this capability yet. Use its implementation and mathematical reference in Overview.</p>}
    {capability.module==="surface"&&<>
      <h4>Surface Atlas journey</h4><p>Compute actual native curvature maps, compare independent formulas and create a new evidence Workbook. No external scientific provider is required.</p>
      <a href={architectureAtlasPublicLink} target="_blank" rel="noreferrer">Open public Surface Atlas</a>
      <NativeSurfaceAtlasPanel initial={initialAtlas} initiallyOpen showArchitectureLink={false} onOpen={r=>setLaunch(architectureAtlasLaunchLink(r))}
        onCapture={onOpenWorkbook?(r,d,g)=>{try{onOpenWorkbook(workbookFromAtlasGrid(r,d,g));}catch{setMessage("Workbook capture unavailable; no result was overwritten.");}}:undefined}/>
      {launch&&<p><a href={launch} target="_blank" rel="noreferrer">Review and open new editable Surface in web Math3D</a>. The current workspace is unchanged.</p>}
      {capability.id==="native.surface.laplace-beltrami"&&<section className="architecture-operation-card">
        <h4>Sphere intrinsic operator example</h4>
        <p>Latitude field f = sin(v); Δg f = −2 sin(v)/R² at u = 0.4, v = 0.6. Radius {initialAtlas?.surfaceId==="sphere"?initialAtlas.parameters.R:2}.</p>
        <button type="button" onClick={()=>{try{setIntrinsic(runArchitectureIntrinsicSphere(initialAtlas));setMessage("");}catch{setMessage("Native intrinsic example unavailable.");}}}>Run sphere Laplace–Beltrami</button>
        {intrinsic&&<><p role="status">{String((intrinsic.payload as Record<string,unknown>).outcome)} · actual: {String((intrinsic.payload as Record<string,unknown>).actual)} · expected: {String((intrinsic.payload as Record<string,unknown>).expected)}</p>
          <details><summary>Typed intrinsic result and receipt</summary><pre className="architecture-json">{JSON.stringify(intrinsic.payload,null,2)}</pre></details>
          {onOpenWorkbook&&<button type="button" onClick={()=>{try{onOpenWorkbook(workbookFromIntrinsicSphere(intrinsic));}catch{setMessage("Unable to capture intrinsic evidence.");}}}>Create intrinsic evidence Workbook</button>}</>}
      </section>}
      {message&&<p role="status">{message}</p>}
    </>}
  </section>;
}
