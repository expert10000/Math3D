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

import {createAtlasImplicitSurfaceDocument,constructNativeSurface,surfaceAtlasRegistry} from "@math3d/core";
import {extractAtlasImplicitMesh} from "../surfaceAnalysis/atlasImplicitMesh";
describe("Native bounded implicit preview and construction handoff",()=>{
  it("shows construction controls and only exposes native implicit preview on an eligible locus",()=>{
    const curve=renderToStaticMarkup(<AtlasCataloguePanel mode="curve" query="circle" onOpenCurve={()=>{}}/>);
    expect(curve).toContain("Native constructions");expect(curve).toContain("Open constructed Graph copy");
    const preview=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="scherk-second" onOpenImplicit={()=>{}}/>);
    expect(preview).toContain("Generate implicit preview");expect(preview).not.toContain("Open native implicit editor copy");
    const singular=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="fresnel-wave-surface" onOpenImplicit={()=>{}}/>);
    expect(singular).not.toContain("Generate implicit preview");expect(singular).toContain("Reference only");
  });
  it("extracts closed-reference sphere and torus meshes in the stated bounds with finite samples",()=>{
    for(const id of ["sphere","torus"]){
      const entry=surfaceAtlasRegistry.get(id)!,i=entry.representations.findIndex(r=>r.kind==="implicit");
      const document=createAtlasImplicitSurfaceDocument(id,{},i);
      const low=extractAtlasImplicitMesh(document,16),high=extractAtlasImplicitMesh(document,40);
      expect(high.indices.length).toBeGreaterThan(low.indices.length);
      expect(high.maxResidual,id).toBeLessThan(low.maxResidual);
      expect(high.positions.every(Number.isFinite)).toBe(true);
      expect(high.indices.every(i=>i<high.positions.length/3)).toBe(true);
      expect(high.sourceHash).toBe(document.identity.structuralHash);
      for(let j=0;j<high.positions.length;j++)expect(Math.abs(high.positions[j]!)).toBeLessThanOrEqual(4.000001);
    }
    expect(()=>extractAtlasImplicitMesh(createAtlasImplicitSurfaceDocument("sphere",{},1),100)).toThrow();
  });
  it("restores a constructed chart through the same actual parametric editor adapter",()=>{
    const source=createSurfaceAtlasCandidateDocument("plane");
    const result=constructNativeSurface(source,{kind:"translate",vector:[0,0,1]},"fixture");
    const seed=surfaceEditorSeed(parseSurfaceDocument(serializeSurfaceDocument(result)));
    expect(seed.z).toContain("1");
  });
});
