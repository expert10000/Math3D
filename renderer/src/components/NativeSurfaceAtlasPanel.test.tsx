import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {createAtlasReference,createAtlasSurfaceDocument} from "@math3d/core";
import {NativeSurfaceAtlasPanel,NativeSurfaceAtlasLaunchDialog} from "./NativeSurfaceAtlasPanel";

describe("MK-D06 Surface Atlas integration controls",()=>{
  it("reviews a versioned link without automatically opening or sampling a Surface",()=>{
    let opened=0;
    const html=renderToStaticMarkup(<NativeSurfaceAtlasLaunchDialog reference={createAtlasReference("torus",{R:3,r:1},[0,0],"H")} onClose={()=>{}} onOpen={()=>{opened++;}}/>);
    expect(html).toContain("Open editable Surface");expect(html).toContain("Surface Handbook");
    expect(html).toContain("Compute native maps");expect(html).not.toContain('data-testid="native-surface-atlas-result"');
    expect(opened).toBe(0);
  });
  it("offers a revision-preserving parameter edit for a current qualified source",()=>{
    const current=createAtlasSurfaceDocument(createAtlasReference("cylinder"));
    const html=renderToStaticMarkup(<NativeSurfaceAtlasPanel current={current} onOpen={()=>{}} onUpdate={()=>{}}/>);
    expect(html).toContain("Apply parameters to current Surface");expect(html).toContain("Current Surface matches its Atlas reference.");
  });
});
