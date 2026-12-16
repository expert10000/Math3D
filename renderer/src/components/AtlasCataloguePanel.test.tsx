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
import {extractAtlasImplicitMesh,extractAdaptiveAtlasImplicitMesh} from "../surfaceAnalysis/atlasImplicitMesh";
describe("Native bounded implicit preview and construction handoff",()=>{
  it("shows construction controls and only exposes native implicit preview on an eligible locus",()=>{
    const curve=renderToStaticMarkup(<AtlasCataloguePanel mode="curve" query="circle" onOpenCurve={()=>{}}/>);
    expect(curve).toContain("Native constructions");expect(curve).toContain("Open constructed Graph copy");
    const preview=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="scherk-second" onOpenImplicit={()=>{}}/>);
    expect(preview).toContain("Generate implicit preview");expect(preview).not.toContain("Open native implicit editor copy");
    const singular=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="fresnel-wave-surface" onOpenImplicit={()=>{}}/>);
    expect(singular).toContain("Generate implicit preview");expect(singular).toContain("Adaptive singularity-aware");
    expect(singular).not.toContain("Open native implicit editor copy");
    const gated=renderToStaticMarkup(<AtlasCataloguePanel mode="surface" query="whitney-umbrella" onOpenImplicit={()=>{}}/>);
    expect(gated).not.toContain("Generate implicit preview");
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


import {createSurfaceDocument} from "@math3d/core";
describe("Interval-pruned adaptive implicit contour",()=>{
  const doc=(F:string)=>createSurfaceDocument({stableKey:["adaptive-test",F],metadata:{title:"Test"},source:{
    representation:"implicit",domain:{kind:"implicit-box",bounds:[-1,1,-1,1,-1,1]},units:{length:"unitless",angle:"rad"},
    orientation:{convention:"level-gradient",sign:1},definition:{familyId:"test.implicit",expressions:{F}},parameters:{},branchPolicy:null}});
  it("prunes empty boxes, converges on a sphere and contours only the matching finest lattice",()=>{
    const d=createAtlasImplicitSurfaceDocument("sphere",{},1);
    const low=extractAdaptiveAtlasImplicitMesh(d,4),high=extractAdaptiveAtlasImplicitMesh(d,5);
    expect(high.indices.length).toBeGreaterThan(low.indices.length);
    expect(high.maxResidual!).toBeLessThan(low.maxResidual!);
    expect(high.sampleCount).toBeLessThan(33**3);
    expect(high.adaptive.pruned).toBeGreaterThan(0);
    expect(high.adaptive.maskedCritical).toBe(0);
    expect(high.adaptive.maskedDomain).toBe(0);
    expect(high.sourceHash).toBe(d.identity.structuralHash);
    expect(high.positions.every(Number.isFinite)).toBe(true);
    expect(high.adaptive.topologyCertified).toBe(false);
  });
  it("masks non-grid-aligned stationary zero candidates and domain-risk cells",()=>{
    const cone=doc("x^2+y^2-(z-0.13)^2"),a=extractAdaptiveAtlasImplicitMesh(cone,4),b=extractAdaptiveAtlasImplicitMesh(cone,4);
    expect(a.indices.length).toBeGreaterThan(0);
    expect(a.adaptive.maskedCritical).toBeGreaterThan(0);
    expect(a.adaptive.masks.some(m=>m.reason==="possible-critical"&&Math.abs(m.center[2]-.13)<.14)).toBe(true);
    expect(a).toEqual(b);
    const pole=extractAdaptiveAtlasImplicitMesh(doc("1/x"),4);
    expect(pole.indices.length).toBe(0);expect(pole.maxResidual).toBeNull();
    expect(pole.adaptive.maskedDomain).toBeGreaterThan(0);
    expect(()=>extractAdaptiveAtlasImplicitMesh(doc("sin(x)+y"),4)).toThrow(/integer powers/);
    expect(()=>extractAdaptiveAtlasImplicitMesh(cone,7)).toThrow();
  });
  it("contours singular reference loci only with conservative preview classification",()=>{
    for(const id of ["horn-torus","cayley-nodal-cubic","kummer-quartic-mu2","fresnel-wave-surface","kiss-surface"]){
      const entry=surfaceAtlasRegistry.get(id)!,i=entry.representations.findIndex(r=>r.kind==="implicit");
      const d=createAtlasImplicitSurfaceDocument(id,{},i);
      expect(()=>extractAtlasImplicitMesh(d,16),id).toThrow(/adaptive/);
      const result=extractAdaptiveAtlasImplicitMesh(d,5);
      expect(result.indices.length,id).toBeGreaterThan(0);
      expect(result.adaptive.maskedCritical,id).toBeGreaterThan(0);
      expect(result.adaptive.maskedDomain,id).toBe(0);
      expect(result.positions.every(Number.isFinite),id).toBe(true);
    }
  }, 20_000);
});

import {probeAtlasImplicitSurface} from "@math3d/core";
import {analyzeAtlasTriangleBranches} from "../surfaceAnalysis/atlasImplicitBranches";
import {atlasImplicitPreviewEvidence,restoreAtlasImplicitPreview,exportAtlasImplicitObj} from "../surfaceAnalysis/atlasImplicitEvidence";
describe("SA-10 / SA-11 / SA-12 bounded scientific evidence",()=>{
  const doc=(F:string)=>createSurfaceDocument({stableKey:["adaptive-qualification",F],metadata:{title:"Test"},source:{
    representation:"implicit",domain:{kind:"implicit-box",bounds:[-2,2,-2,2,-2,2]},units:{length:"unitless",angle:"rad"},
    orientation:{convention:"level-gradient",sign:1},definition:{familyId:"test.implicit",expressions:{F}},parameters:{},branchPolicy:null}});
  it("refines roots, preserves shared edges and estimates local errors on a sphere",()=>{
    const d=doc("x^2+y^2+z^2-0.81"),a=extractAdaptiveAtlasImplicitMesh(d,4),b=extractAdaptiveAtlasImplicitMesh(d,5);
    expect(a.adaptive.refinementSamples).toBeGreaterThan(0);
    expect(b.adaptive.maxEdgeBracket).toBeLessThan(a.adaptive.maxEdgeBracket);
    expect(b.adaptive.maxLocalDistanceProxy!).toBeLessThan(a.adaptive.maxLocalDistanceProxy!);
    expect(b.adaptive.branches.branchCount).toBe(1);
    expect(b.adaptive.branches.boundaryEdges).toBe(0);
    expect(b.adaptive.branches.nonmanifoldEdges).toBe(0);
    expect(b.adaptive.topologyCertified).toBe(false);
  });
  it("recognizes disconnected regular patches and masks face ambiguity without claiming topology",()=>{
    const d=doc("((x+1)^2+y^2+z^2-0.36)*((x-1)^2+y^2+z^2-0.36)");
    const mesh=extractAdaptiveAtlasImplicitMesh(d,5);
    expect(mesh.adaptive.branches.branchCount).toBe(2);
    const saddle=extractAdaptiveAtlasImplicitMesh(doc("(x-0.013)*(y-0.027)+0.005*z"),4);
    expect(saddle.adaptive.maskedAmbiguous).toBeGreaterThan(0);
    expect(saddle.adaptive.masks.some(m=>m.reason==="branch-ambiguous")).toBe(true);
    const p=new Float32Array([0,0,0,1,0,0,0,1,0,0,0,0,0,0,1,-1,0,0]);
    expect(analyzeAtlasTriangleBranches(p,new Uint32Array([0,1,2,3,4,5])).branchCount).toBe(2);
  });
  it("computes native gradient, Hessian-derived level curvatures, and refuses stationary points",()=>{
    for(const factor of [1,100,-3]){
      const d=doc(factor+"*(x^2+y^2+z^2-1)"),p=probeAtlasImplicitSurface(d,[1,0,0]);
      expect(p.status).toBe("regular-level");
      expect(p.mean).toBeCloseTo(Math.sign(factor),11);expect(p.gaussian).toBeCloseTo(1,11);
      expect(p.distanceProxy).toBeCloseTo(0,12);
    }
    const p=probeAtlasImplicitSurface(doc("x^2+y^2-z^2"),[0,0,0]);
    expect(p.status).toBe("near-stationary");expect(p.normal).toBeNull();expect(p.gaussian).toBeNull();
    const outside=probeAtlasImplicitSurface(doc("x^2+y^2-1"),[3,0,0]);
    expect(outside.status).toBe("undefined");
  });
  it("reopens exact source receipt and recomputes deterministic mesh instead of trusting edited evidence",()=>{
    const d=doc("x^2+y^2+z^2-0.81"),mesh=extractAdaptiveAtlasImplicitMesh(d,4);
    const evidence=atlasImplicitPreviewEvidence(d,mesh,{method:"adaptive",depth:4});
    const altered={...evidence,evidence:{triangleCount:1}};
    const reopened=restoreAtlasImplicitPreview(d,JSON.stringify(altered));
    expect(reopened.settings).toEqual({method:"adaptive",depth:4});
    expect(reopened.mesh.positions).toEqual(mesh.positions);expect(reopened.mesh.indices).toEqual(mesh.indices);
    expect(()=>restoreAtlasImplicitPreview(doc("x^2+y^2-1"),JSON.stringify(evidence))).toThrow(/different source/);
    expect(()=>restoreAtlasImplicitPreview(d,JSON.stringify({...evidence,settings:{method:"adaptive",depth:12}}))).toThrow(/settings/);
    const obj=exportAtlasImplicitObj(mesh);
    expect(obj.split("\n").filter(x=>x.startsWith("f "))).toHaveLength(mesh.indices.length/3);
    expect(obj.split("\n").filter(x=>x.startsWith("v "))).toHaveLength(mesh.positions.length/3);
    expect(obj).toContain(d.identity.structuralHash);
  });
  it("previews the analytic genus-two example without claiming numerical genus qualification",()=>{
    const d=createAtlasImplicitSurfaceDocument("double-torus-thickened-region"),mesh=extractAdaptiveAtlasImplicitMesh(d,5);
    expect(mesh.indices.length).toBeGreaterThan(0);
    expect(mesh.adaptive.topologyCertified).toBe(false);
    expect(mesh.adaptive.maskedDomain).toBe(0);
  });
});

import {certifyAtlasQuadraticSingularity} from "@math3d/core";
import {analyzeAtlasMeshTopology,atlasMeshEdgePath} from "../surfaceAnalysis/atlasMeshTopology";
import {sampleAtlasCurvatureField,studyAtlasImplicitResolution,atlasSurfaceStudyReport} from "../surfaceAnalysis/atlasSurfaceStudy";
describe("SA-14–17 scientific surface study",()=>{
  const doc=(F:string)=>createSurfaceDocument({stableKey:["study",F],metadata:{title:"Test"},source:{
    representation:"implicit",domain:{kind:"implicit-box",bounds:[-2,2,-2,2,-2,2]},units:{length:"unitless",angle:"rad"},orientation:{convention:"level-gradient",sign:1},definition:{familyId:"test.implicit",expressions:{F}},parameters:{},branchPolicy:null}});
  it("proves exact isolated quadratic zeros and exclusion without numerical tolerances",()=>{
    expect(certifyAtlasQuadraticSingularity(doc("(3*x-1)^2+(2*y+1)^2-z^2"))).toMatchObject({status:"isolated",point:["1/3","-1/2","0"],fieldAtStationary:"0"});
    expect(certifyAtlasQuadraticSingularity(doc("x^2+y^2+z^2-1"))).toMatchObject({status:"excluded",fieldAtStationary:"-1"});
    expect(certifyAtlasQuadraticSingularity(doc("x^2+y^2"))).toMatchObject({status:"unresolved"});
    expect(certifyAtlasQuadraticSingularity(doc("x^4+y^2-z^2"))).toMatchObject({status:"unsupported"});
    expect(certifyAtlasQuadraticSingularity(doc("x-.001"))).toMatchObject({status:"unsupported"});
  });
  it("counts mesh topology and rejects vertex pinches, duplicates and degenerate faces",()=>{
    const tetra=new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]),indices=new Uint32Array([0,2,1,0,1,3,1,2,3,2,0,3]);
    expect(analyzeAtlasMeshTopology(tetra,indices).components[0]).toMatchObject({vertices:4,edges:6,faces:4,euler:2,genus:0,boundaryLoops:0,orientable:true,manifold:true});
    const p=new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1,-1,0,0]);
    expect(analyzeAtlasMeshTopology(p,new Uint32Array([0,1,2,0,3,4]))).toMatchObject({nonmanifoldVertices:1,components:[{manifold:false,genus:null}]});
    expect(analyzeAtlasMeshTopology(tetra,new Uint32Array([...indices,0,2,1])).components[0]?.genus).toBeNull();
    expect(analyzeAtlasMeshTopology(tetra,new Uint32Array([0,1,2])).components[0]).toMatchObject({euler:1,boundaryLoops:1,genus:0});
  });
  it("qualifies sampled sphere topology, path, principal directions and resolution evidence",()=>{
    const d=doc("x^2+y^2+z^2-0.81"),mesh=extractAdaptiveAtlasImplicitMesh(d,4),topology=analyzeAtlasMeshTopology(mesh.positions,mesh.indices);
    expect(topology.components[0]).toMatchObject({euler:2,genus:0,boundaryLoops:0,manifold:true});
    const path=atlasMeshEdgePath(mesh.positions,mesh.indices,[.9,0,0],[-.9,0,0]);expect(path?.length).toBeGreaterThan(1.8);
    const field=sampleAtlasCurvatureField(d,mesh,24);expect(field.length).toBeGreaterThan(5);expect(field.every(p=>p.directions===null)).toBe(true);
    const p=probeAtlasImplicitSurface(doc("x^2+y^2-1"),[1,0,0]);expect(p.principalDirections).not.toBeNull();expect(Math.abs(p.principalDirections![0][2])).toBeCloseTo(1,12);
    const study=studyAtlasImplicitResolution(d,[4,5]);expect(study[1]!.maxLocalDistanceProxy!).toBeLessThan(study[0]!.maxLocalDistanceProxy!);
    expect(atlasSurfaceStudyReport(d,mesh,{study})).toMatchObject({sourceHash:d.identity.structuralHash,study:{study},meshTopology:{status:"analyzed"}});
  });
});
