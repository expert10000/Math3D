import {describe,it,expect} from "vitest";
import {createSurfaceDocument,certifyAtlasPolynomialSingularities,solveAtlasImplicitGeodesic,createAtlasCostaPeriodMesh,atlasRiemannPeriod,sampleAtlasRiemannPeriod,
  createSurfaceAtlasCandidateDocument,parseMathematicalExpression,compileMathematicalNumericExpression,serializeMathematicalAst,parseMathematicalAst,
  formatMathematicalExpression,evaluateNativeBinarySpecialFunction} from "@math3d/core";
import {analyzeAtlasMeshTopology} from "../../renderer/src/surfaceAnalysis/atlasMeshTopology";
import {extractAtlasMixedHeightMesh,qualifiesAtlasMixedHeight} from "../../renderer/src/surfaceAnalysis/atlasMixedHeightMesh";
import {exportAtlasStudyProject,restoreAtlasStudyProject} from "../../renderer/src/surfaceAnalysis/atlasStudyProject";
import {previewProjectImport} from "../../renderer/src/projects/projectTransfer";
const doc=(F:string,bounds=[-2,2,-2,2,-2,2])=>createSurfaceDocument({stableKey:["phase15",F],metadata:{title:"Atlas test"},
  source:{representation:"implicit",domain:{kind:"implicit-box",bounds},units:{length:"unitless"},orientation:{convention:"level-gradient",sign:1},
    definition:{familyId:"atlas-test",expressions:{F}},parameters:{},branchPolicy:null}});
describe("CA-15–17 / SA-18–22",()=>{
  it("isolates a nonquadratic saddle exactly, excludes a smooth level and withholds a degenerate witness",()=>{
    const r=certifyAtlasPolynomialSingularities(doc("x^2+y^2-z^2+x^4"));expect(r.status).toBe("isolated");expect(r.points[0]?.coordinates).toEqual(["0","0","0"]);
    expect(certifyAtlasPolynomialSingularities(doc("x^2+y^2+z^2-1")).status).toBe("excluded");
    expect(certifyAtlasPolynomialSingularities(doc("x^4+y^4+z^4"),{maxDepth:4}).status).toBe("partial");
    expect(certifyAtlasPolynomialSingularities(doc("sin(x)+y")).status).toBe("unsupported");
  });
  it("builds stitched mixed-height seams, rejects a multivalued sphere",()=>{
    const height=doc("z-x^4/2-y^2/10",[-1,1,-1,1,-2,2]);
    expect(qualifiesAtlasMixedHeight(height)).toBe(true);
    const m=extractAtlasMixedHeightMesh(height,5,.002),t=analyzeAtlasMeshTopology(m.positions,m.indices);
    expect(Object.keys(m.levels).length).toBeGreaterThan(1);expect(m.stitchedEdgeVertices).toBeGreaterThan(0);
    expect(t.components).toHaveLength(1);expect(t.nonmanifoldEdges).toBe(0);expect(t.nonmanifoldVertices).toBe(0);
    expect(t.components[0]).toMatchObject({euler:1,boundaryLoops:1,genus:0});expect(m.maxResidual).toBeLessThan(1e-6);
    expect(qualifiesAtlasMixedHeight(doc("x^2+y^2+z^2-1"))).toBe(false);
  });
  it("integrates an actual sphere great circle and reports conservation",()=>{
    const sphere=doc("x^2+y^2+z^2-1");
    const result=solveAtlasImplicitGeodesic(sphere,{point:[1,0,0],direction:[0,1,0],length:Math.PI/2});
    expect(result.status,result.reason).toBe("completed");const last=result.trajectory.at(-1)!;
    expect(Math.hypot(last.position[0],last.position[1]-1,last.position[2])).toBeLessThan(1e-7);
    expect(result.maxSpeedDrift).toBeLessThan(1e-7);expect(result.maxDistanceProxy).toBeLessThan(1e-7);
    expect(solveAtlasImplicitGeodesic(sphere,{point:[1,0,0],direction:[1,0,0],length:1}).status).toBe("invalid");
  });
  it("identifies Costa periods using shared indices and verifies the skew Riemann translation",()=>{
    const m=createAtlasCostaPeriodMesh(48),t=analyzeAtlasMeshTopology(m.positions,m.indices);
    expect(t.components).toHaveLength(1);expect(t.components[0],JSON.stringify(t.components)).toMatchObject({euler:-3,boundaryLoops:3,genus:1,manifold:true});
    const p=atlasRiemannPeriod();
    for(const [u,v] of [[.2,.3],[-.7,1.1],[.55,3]]){
      const a=sampleAtlasRiemannPeriod(u!,v!)!,b=sampleAtlasRiemannPeriod(u!+p.parameterPeriod,v!+p.angleShift)!;
      expect(Math.hypot(...a.map((x,i)=>b[i]!-x-p.translation[i]!))).toBeLessThan(2e-10);
    }
  });
  it("round-trips extended portable calls, rejects wrong arity and nonqualified partials",()=>{
    const src="jacobisn(x,0.5)+besselj(2,x)+ellipticf(x,0.5)",symbols=[{id:"x",name:"x"}];
    const p=parseMathematicalExpression(src,symbols);expect(p.ok).toBe(true);if(!p.ok)return;
    const ast=parseMathematicalAst(serializeMathematicalAst(p.ast));
    expect(parseMathematicalExpression(formatMathematicalExpression(ast),symbols)).toMatchObject({ok:true,ast});
    const plan=compileMathematicalNumericExpression(ast),d=plan.differentiate({x:1},["x"],{order:2});
    expect(d.status).toBe("value");
    const f=(x:number)=>evaluateNativeBinarySpecialFunction("jacobisn",x,.5)+evaluateNativeBinarySpecialFunction("besselj",2,x)+evaluateNativeBinarySpecialFunction("ellipticf",x,.5);
    const h=1e-4;if(d.status==="value"){expect(d.gradient[0]).toBeCloseTo((f(1+h)-f(1-h))/(2*h),7);expect(d.hessian![0][0]).toBeCloseTo((f(1+h)+f(1-h)-2*f(1))/(h*h),6);}
    for(const source of ["besselj(1)","sin(1,2)","jacobisn(1,2,3)"])expect(parseMathematicalExpression(source).ok).toBe(false);
    const a=parseMathematicalExpression("jacobisn(1,x)",symbols);if(!a.ok)throw Error("parse");
    expect(compileMathematicalNumericExpression(a.ast).differentiate({x:.5},["x"]).status).toBe("unsupported");
  });
  it("exports a real Project package, restores replay inputs, and rejects mismatched sources",()=>{
    const sphere=doc("x^2+y^2+z^2-1"),inputs={settings:{method:"adaptive" as const,depth:4},view:"3d" as const,fieldMode:"mean" as const,
      probe:[1,0,0] as const,polynomial:true,angle:90,geodesic:{point:[1,0,0] as const,direction:[0,1,0] as const,length:1}};
    const raw=exportAtlasStudyProject(sphere,inputs);
    const preview=previewProjectImport(raw);
    expect(preview.documents[0]).toMatchObject({module:"surface",replayVerified:true});
    // The normal mixed-workspace editor currently restores parametric surfaces only.
    expect(preview.canOpenWorkspace).toBe(false);
    const restored=restoreAtlasStudyProject(sphere,raw);
    expect(restored.state).toEqual(inputs);expect(restored.mesh.indices.length).toBeGreaterThan(0);
    expect(()=>restoreAtlasStudyProject(doc("z"),raw)).toThrow(/different/);
  });
  it("opens all three surface additions",()=>{
    for(const id of ["morin-apery-halfway","rembs-positive-curvature","lemon-spindle-inner"])expect(createSurfaceAtlasCandidateDocument(id).source.parameters.candidateId).toBe(id);
  });
});
