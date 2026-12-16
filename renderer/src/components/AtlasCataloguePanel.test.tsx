import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,it,expect} from "vitest";
import {AtlasCataloguePanel} from "./AtlasCataloguePanel";
import {createSurfaceAtlasCandidateDocument,serializeSurfaceDocument,parseSurfaceDocument} from "@math3d/core";
import {surfaceEditorSeed} from "../projects/nativeProjectRestore";

describe("Extended atlas UI and native Surface editor",()=>{
  it("shows formulas, parameters and a fresh launch action without opening on render",()=>{
    let opened=0;
    const html=renderToStaticMarkup(<AtlasCataloguePanel mode="curve" query="rectangular hyperbola" onOpenCurve={()=>opened++}/>);
    expect(html).toContain("Rectangular hyperbola");expect(html).toContain("Atlas parameter a");
    expect(html).toContain("Open fresh Graph copy");expect(html).toContain("Source index");
    expect(opened).toBe(0);
  });
  it("renders supplementary mathematical formula sources",()=>{
    const html=renderToStaticMarkup(<AtlasCataloguePanel mode="curve" query="bicorn"/>);
    expect(html).toContain("https://mathworld.wolfram.com/Bicorn.html");
    expect(html).toContain("Formula reference");
  });
  it("preserves original periodic reference without asserting a welded chart",()=>{
    const initial=createSurfaceAtlasCandidateDocument("torus",{},undefined,"fixture");
    const document=parseSurfaceDocument(serializeSurfaceDocument(initial));
    expect(document.source.parameters.openChart).toBe(true);
    const seed=surfaceEditorSeed(document);
    expect(seed.uMax-seed.uMin).toBeCloseTo(2*Math.PI);
    expect(document.source.parameters.originalChart).toMatchObject({u:{periodic:true},v:{periodic:true}});
  });
  it("preserves the source record but blocks unsupported twisted chart launch",()=>{
    const html=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="mobius-strip" onOpenSurface={()=>{throw new Error("unexpected launch");}}/>);
    expect(html).toContain("Reference only");expect(html).toContain("disabled");
  });
});
