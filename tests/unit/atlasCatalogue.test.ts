import {describe,it,expect} from "vitest";
import {atlasParameters,checkAtlasRepresentation,createAtlasRegistry,curveAtlasRegistry,surfaceAtlasRegistry,resolveCurveIntervals} from "../../packages/core/src/atlas/atlasRegistry";
import {createCurveAtlasPreset,createSurfaceAtlasCandidateDocument} from "../../packages/core/src/atlas/atlasDocuments";
import {bindAtlasExpression,atlasNumber} from "../../packages/core/src/atlas/atlasExpression";
import {instantiateGraph2DPreset} from "../../packages/core/src/graph2dPresets";
import {compileExpression} from "../../packages/core/src/mathExpressionLegacyReal";
import {sampleGraph2DScene} from "../../packages/core/src/graph2dSceneSampling";
import {normalizeSurfaceDocument} from "../../packages/core/src/surfaceDocument";

describe("Atlas normalized catalogue and native adapters",()=>{
  it("retains complete source inventories and alias navigation",()=>{
    expect(curveAtlasRegistry.sourceLinks.length).toBe(226);
    expect(surfaceAtlasRegistry.sourceLinks.filter(x=>x.language==="en").length).toBe(201);
    expect(surfaceAtlasRegistry.sourceLinks.filter(x=>x.language==="fr").length).toBe(209);
    expect(curveAtlasRegistry.filter("Brachistochrone").some(x=>x.id==="cycloid")).toBe(true);
    expect(curveAtlasRegistry.sourceLinks.every(x=>x.atlasIds.length>0)).toBe(true);
  });
  it("binds exact identifiers and the natural logarithm without executable source",()=>{
    expect(atlasNumber("log(e)+R-r",{e:Math.E,R:5,r:2})).toBeCloseTo(4);
    expect(atlasNumber("a**2",{a:-2})).toBe(4);
    expect(()=>bindAtlasExpression("1;alert(1)",{},[])).toThrow();
    expect(()=>atlasNumber("2 3",{})).toThrow();
  });
  it("rejects unknown and out of range parameters",()=>{
    const entry=curveAtlasRegistry.get("circle")!;
    expect(()=>atlasParameters(entry,{nope:2})).toThrow();
    const [key]=Object.keys(entry.parameters);
    expect(()=>atlasParameters(entry,{[key!]:-1})).toThrow();
    expect(()=>atlasParameters(entry,{[key!]:Infinity})).toThrow();
  });
  it("splits focus conic poles and does not include them",()=>{
    const e=curveAtlasRegistry.get("focus-conic")!,p=atlasParameters(e,{e:2});
    const d=resolveCurveIntervals(e,e.representations[e.canonicalRepresentation]!,p);
    expect(d.length).toBeGreaterThan(1);
    expect(d[0]!.includeMax).toBe(false);expect(d[1]!.includeMin).toBe(false);
  });
  it("renders a circle, signed rose and split reciprocal curve with real native sampling",()=>{
    for(const id of ["circle","rose","rectangular-hyperbola","bullet-nose","bifolium","durer-folium"]){
      const document=createCurveAtlasPreset(id).template;
      const series=sampleGraph2DScene({document,viewport:document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
      expect(series.length).toBe(document.source.objects.length);
      expect(series.every(s=>s.artifact.segments.some(segment=>segment.points.length>1)),id).toBe(true);
      if(id==="rectangular-hyperbola"||id==="bullet-nose")expect(document.source.objects.length).toBe(2);
    }
  });
  it("preserves batch 03 branch, source and topology gates",()=>{
    expect(curveAtlasRegistry.entries.length).toBeGreaterThanOrEqual(90);
    expect(surfaceAtlasRegistry.entries.length).toBeGreaterThanOrEqual(80);
    const bullet=curveAtlasRegistry.get("bullet-nose")!;
    expect(resolveCurveIntervals(bullet,bullet.representations[0]!,atlasParameters(bullet)).every(r=>!r.includeMin&&!r.includeMax)).toBe(true);
    for(const id of ["duplicatrix-cubic","inverse-ellipse"]){
      const e=curveAtlasRegistry.get(id)!;
      expect(checkAtlasRepresentation("curve",e,e.representations[0]!,atlasParameters(e)).available).toBe(true);
      expect(checkAtlasRepresentation("curve",e,e.representations[1]!,atlasParameters(e)).available).toBe(false);
    }
    for(const id of ["boy-apery","cross-cap-projective","sine-surface","kummer-quartic-mu2"]){
      const e=surfaceAtlasRegistry.get(id)!;
      expect(checkAtlasRepresentation("surface",e,e.representations[0]!,atlasParameters(e)).available).toBe(false);
    }
    const bicorn=curveAtlasRegistry.get("bicorn")!;
    expect(bicorn.source.formulaReferences).toContain("https://mathworld.wolfram.com/Bicorn.html");
    expect(()=>createAtlasRegistry("curve",[{...bicorn,source:{...bicorn.source,formulaReferences:["javascript:alert(1)"]}}])).toThrow();
    expect(()=>createAtlasRegistry("curve",[{...bicorn,source:{...bicorn.source,formulaReferences:["https://user:pass@example.com/"]}}])).toThrow();
  });
  it("launches every CA-04 and SA-04 canonical chart and preserves algebraic gates",()=>{
    const newCurves=["alysoid-parabolic-mannheim","anguinea","bernoullian-quartic","capricornoid","zahradnik-circle-line","clinoid","conchal","cornoid","durer-shell","fish-viviani-projection","freeth-nephroid","humbert-cubic","klein-quartic-real-affine","lame-cubic","maltese-cross-sextic","orthotomic-ellipse","equilateral-trefoil","tractrix-spiral"];
    const newSurfaces=["conocuneus","cyclotomic-circle","cornucopia","darboux-screw-parabola","milk-carton","rotoid-full-twist","tannery-pear","pedal-ellipsoid","polar-developable-helix","sine-torus-sector","sievert-positive-curvature"];
    for(const [registry,ids] of [[curveAtlasRegistry,newCurves],[surfaceAtlasRegistry,newSurfaces]] as const){
      for(const id of ids){
        const e=registry.get(id)!;
        expect(e,id).toBeDefined();
        for(const v of [{},...e.presets.map(p=>p.values)]){
          const p=atlasParameters(e,v),availability=checkAtlasRepresentation(registry.mode,e,e.representations[e.canonicalRepresentation]!,p);
          expect(availability,id+" "+JSON.stringify(availability)).toEqual({available:true});
        }
      }
    }
    for(const id of ["zahradnik-circle-line","equilateral-trefoil"]){
      const e=curveAtlasRegistry.get(id)!;
      expect(checkAtlasRepresentation("curve",e,e.representations[1]!,atlasParameters(e)).available).toBe(false);
    }
    for(const id of ["humbert-cubic","equilateral-trefoil"]){
      const e=curveAtlasRegistry.get(id)!;
      const intervals=resolveCurveIntervals(e,e.representations[0]!,atlasParameters(e));
      expect(intervals).toHaveLength(3);
      expect(intervals.every(d=>!d.includeMin&&!d.includeMax)).toBe(true);
      const document=createCurveAtlasPreset(id).template;
      expect(document.source.objects).toHaveLength(3);
    }
  });
  it("samples new CA-04 curves using native Graph sampling",()=>{
    for(const id of ["anguinea","capricornoid","freeth-nephroid","maltese-cross-sextic","humbert-cubic","equilateral-trefoil"]){
      const document=createCurveAtlasPreset(id).template;
      const series=sampleGraph2DScene({document,viewport:document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
      expect(series.length,id).toBe(document.source.objects.length);
      expect(series.every(s=>s.artifact.segments.some(segment=>segment.points.length>1)),id).toBe(true);
    }
  });
  it("opens every accepted representation and preset as a valid native document",()=>{
    const counts={curve:0,surface:0,reference:0};
    for(const registry of [curveAtlasRegistry,surfaceAtlasRegistry]){
      for(const entry of registry.entries){
        for(const v of [{},...entry.presets.map(p=>p.values)]){
          const p=atlasParameters(entry,v);
          for(const [index,rep] of entry.representations.entries()){
            const a=checkAtlasRepresentation(registry.mode,entry,rep,p);
            if(!a.available){counts.reference++;continue;}
            if(registry.mode==="curve"){
              const preset=createCurveAtlasPreset(entry.id,p,index);
              const one=instantiateGraph2DPreset(preset,"first"),two=instantiateGraph2DPreset(preset,"second");
              expect(one.document.identity.id).not.toBe(two.document.identity.id);counts.curve++;
            }else{
              const one=createSurfaceAtlasCandidateDocument(entry.id,p,index,"first");
              expect(normalizeSurfaceDocument(one).ok).toBe(true);
              expect(one.source.parameters.openChart).toBe(true);
              const d=one.source.domain as {u:{min:number;max:number};v:{min:number;max:number}};
              const vars={u:(d.u.min+d.u.max)/2,v:(d.v.min+d.v.max)/2};
              for(const formula of Object.values(one.source.definition.expressions!)){
                const compiled=compileExpression(formula,["u","v"]);
                expect(compiled.fn,entry.id).toBeDefined();
                expect(Number.isFinite(compiled.fn!(vars)),entry.id).toBe(true);
              }
              counts.surface++;
            }
          }
        }
      }
    }
    console.log("Atlas native representation scenarios",counts);
    expect(counts.curve).toBeGreaterThan(40);expect(counts.surface).toBeGreaterThan(20);expect(counts.reference).toBeGreaterThan(0);
  }, 20_000);
});

import {constructNativeCurve,createConstructedCurveAtlasPreset,constructNativeSurface,constructNativeRuledSurface,constructNativeRevolutionSurface} from "../../packages/core/src/atlas/atlasConstructions";
import {checkAtlasImplicitSurface,createAtlasImplicitSurfaceDocument,atlasImplicitEditorSeed} from "../../packages/core/src/atlas/atlasImplicit";
import {parseGraph2DExpression,evaluateGraph2DExpression} from "../../packages/core/src/graph2dExpression";
import {parseSurfaceDocument,serializeSurfaceDocument} from "../../packages/core/src/surfaceDocument";
const axis={min:0,max:2*Math.PI,includeMin:true,includeMax:true};
const at=(expression:string,scope:Record<string,number>)=>{
  const parsed=parseGraph2DExpression(expression,Object.keys(scope));if(!parsed.ok)throw Error(expression);
  const result=evaluateGraph2DExpression(parsed.ast,scope);if(!result.ok)throw Error(expression);
  return result.value;
};
describe("CA-05 / SA-05 and native construction operators",()=>{
  it("accepts new bounded representations (Fresnel is adaptive-preview only)",()=>{
    for(const [registry,ids] of [[curveAtlasRegistry,["abdank-quadratrix","cayley-oval","radioid-pseudoelliptic","tangentoid","cyclic-harmonic","beetle-astroid-pedal","ophiuroid","sici-series"]],
      [surfaceAtlasRegistry,["gaudi-sinusoidal-conoid","jeener-enneper-degree-five","jorge-meeks-trinoid-patch"]]] as const){
      for(const id of ids){
        const e=registry.get(id)!;expect(e,id).toBeDefined();
        for(const v of [{},...e.presets.map(p=>p.values)]){
          const a=checkAtlasRepresentation(registry.mode,e,e.representations[e.canonicalRepresentation]!,atlasParameters(e,v));
          expect(a,id+" "+JSON.stringify(a)).toEqual({available:true});
        }
      }
    }
    const e=surfaceAtlasRegistry.get("fresnel-wave-surface")!;
    expect(checkAtlasImplicitSurface(e,e.representations[0]!,atlasParameters(e)).available).toBe(true);
    expect(atlasImplicitEditorSeed(createAtlasImplicitSurfaceDocument(e.id))).toBeNull();
  });
  it("constructs exact circle transformations and verifies algebraic and differential invariants",()=>{
    const input={x:"2*cos(t)",y:"2*sin(t)",intervals:[axis]};
    for(const [operator,radius] of [[{kind:"scale",factor:3},6],[{kind:"rotate",angle:1.2},2],[{kind:"invert",center:[0,0],radius:3},4.5],
      [{kind:"pedal",center:[0,0]},2],[{kind:"orthotomic",center:[0,0]},4],[{kind:"offset",distance:.5},1.5],[{kind:"evolute"},0]] as const){
      const out=constructNativeCurve(input,operator);
      for(const t of [0,.3,1.9,3.8,6]){
        expect(Math.hypot(at(out.x,{t}),at(out.y,{t})),operator.kind).toBeCloseTo(radius,7);
      }
      expect(out.preflight.globalRegularity).toBe(false);
    }
    const shifted=constructNativeCurve(input,{kind:"translate",vector:[4,-3]});
    expect(at(shifted.x,{t:0})).toBeCloseTo(6);expect(at(shifted.y,{t:0})).toBeCloseTo(-3);
  });
  it("rejects known sampled degeneracies, invalid vectors, implicit sources and unsafe syntax",()=>{
    const input={x:"t",y:"0",intervals:[{...axis,min:-1,max:1}]};
    expect(()=>constructNativeCurve(input,{kind:"evolute"})).toThrow(/Degenerate/);
    expect(()=>constructNativeCurve(input,{kind:"invert",center:[0,0],radius:1})).toThrow(/Degenerate/);
    expect(()=>constructNativeCurve({...input,x:"t;alert(1)"},{kind:"translate",vector:[0,0]})).toThrow();
    expect(()=>constructNativeCurve(input,{kind:"scale",factor:0})).toThrow(/Zero scale/);
    expect(()=>createConstructedCurveAtlasPreset("cayley-oval",{},0,{kind:"scale",factor:2})).toThrow(/Implicit inputs/);
  });
  it("launches fresh Graph copies for explicit, parametric and polar construction paths",()=>{
    for(const id of ["circle","anguinea","rose","tangentoid"]){
      const entry=curveAtlasRegistry.get(id)!;
      const preset=createConstructedCurveAtlasPreset(id,{},entry.canonicalRepresentation,{kind:"translate",vector:[1,-1]});
      expect(preset.template.source.objects.every(o=>o.kind==="parametric")).toBe(true);
      const first=instantiateGraph2DPreset(preset,"first"),second=instantiateGraph2DPreset(preset,"second");
      expect(first.document.identity.id).not.toBe(second.document.identity.id);
      expect(preset.description).toContain(id);
      const series=sampleGraph2DScene({document:first.document,viewport:first.document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
      expect(series.every(s=>s.artifact.segments.some(seg=>seg.points.length>1)),id).toBe(true);
    }
  });
  it("qualifies derived surface coordinates and retains source provenance on cold parse",()=>{
    const source=createSurfaceAtlasCandidateDocument("plane"),input=source.source.definition.expressions!;
    const shifted=constructNativeSurface(source,{kind:"translate",vector:[1,2,3]},"new");
    const out=parseSurfaceDocument(serializeSurfaceDocument(shifted));
    expect(out.identity.id).not.toBe(source.identity.id);
    expect(out.source.parameters.construction).toMatchObject({sourceId:source.identity.id,sourceHash:source.identity.structuralHash,globalRegularity:false});
    for(const [i,k] of ["x","y","z"].entries())expect(at(out.source.definition.expressions![k]!,{u:.1,v:.2})-at(input[k]!,{u:.1,v:.2})).toBeCloseTo(i+1);
    const chart=constructNativeRuledSurface(["u","0","0"],["u","2","u"],{min:-1,max:1,includeMin:true,includeMax:true});
    const f=chart.source.definition.expressions!;
    expect(at(f.y!,{u:.5,v:.25})).toBeCloseTo(.5);expect(at(f.z!,{u:.5,v:.25})).toBeCloseTo(.125);
    const cylinder=constructNativeRevolutionSurface("2","u",{min:-1,max:1,includeMin:true,includeMax:true});
    for(const op of [{kind:"offset",distance:.5},{kind:"pedal",center:[0,0,0]},{kind:"invert",center:[0,0,0],radius:2},{kind:"scale",factor:2}] as const){
      const result=constructNativeSurface(cylinder,op),f=result.source.definition.expressions!;
      const r=Math.hypot(at(f.x!,{u:0,v:.3}),at(f.y!,{u:0,v:.3}));
      expect(r,op.kind).toBeCloseTo(op.kind==="offset"?1.5:op.kind==="scale"?4:2,7);
    }
  });
  it("keeps implicit bounded preview and legacy editor compatibility separate",()=>{
    const get=(id:string)=>{const entry=surfaceAtlasRegistry.get(id)!;return {entry,rep:entry.representations.find(r=>r.kind==="implicit")!};};
    for(const id of ["sphere","torus","hyperboloid-two-sheet","scherk-second"]){
      const {entry,rep}=get(id);
      expect(checkAtlasImplicitSurface(entry,rep,atlasParameters(entry))).toEqual({available:true});
      const doc=createAtlasImplicitSurfaceDocument(id,{},entry.representations.indexOf(rep)),reopened=parseSurfaceDocument(serializeSurfaceDocument(doc));
      expect(reopened.source.domain).toEqual({kind:"implicit-box",bounds:rep.plotBox});
      expect(atlasImplicitEditorSeed(reopened)===null,id).toBe(id==="scherk-second");
      expect(checkAtlasRepresentation("surface",entry,rep,atlasParameters(entry)).available).toBe(false);
    }
    for(const id of ["horn-torus","cassini-surface","cayley-nodal-cubic","kummer-quartic-mu2","fresnel-wave-surface","kiss-surface"]){
      const {entry,rep}=get(id);
      expect(checkAtlasImplicitSurface(entry,rep,atlasParameters(entry)).available,id).toBe(true);
      const d=parseSurfaceDocument(serializeSurfaceDocument(createAtlasImplicitSurfaceDocument(id,{},entry.representations.indexOf(rep))));
      expect(d.source.parameters.adaptiveSingularityPreview).toBe(true);expect(atlasImplicitEditorSeed(d)).toBeNull();
    }
    for(const id of ["whitney-umbrella","pedal-ellipsoid"]){
      const {entry,rep}=get(id);
      expect(checkAtlasImplicitSurface(entry,rep,atlasParameters(entry)).available,id).toBe(false);
      expect(()=>createAtlasImplicitSurfaceDocument(id,{},entry.representations.indexOf(rep))).toThrow();
    }
  });
});

describe("CA-08 / SA-08 native source additions",()=>{
  it("launches new bounded canonical formulas, including the native integral curves",()=>{
    for(const [registry,ids] of [[curveAtlasRegistry,["besace-viviani","catalan-roulette","jerabek-k2","divergent-parabola","chasles-homogeneous-cubic","kiss-quintic","holditch-ellipse","negative-pedal-ellipse","barycentric-circle","sici-native","cornu-spiral"]],
      [surfaceAtlasRegistry,["oloid-support-patch","constant-pressure-tower","focal-parabolic-cylinder","guimard-related-roof","spherical-catacaustic-patch"]]] as const){
      for(const id of ids){
        const e=registry.get(id)!;
        expect(checkAtlasRepresentation(registry.mode,e,e.representations[e.canonicalRepresentation]!,atlasParameters(e)),id).toEqual({available:true});
        if(registry.mode==="curve"){
          const document=createCurveAtlasPreset(id).template;
          const result=sampleGraph2DScene({document,viewport:document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
          expect(result.some(r=>r.artifact.segments.some(seg=>seg.points.length>1)),id).toBe(true);
        }else expect(normalizeSurfaceDocument(createSurfaceAtlasCandidateDocument(id)).ok,id).toBe(true);
      }
    }
  });
});

describe("CA-09 / SA-09 independently constructed chart examples",()=>{
  it("launches eligible charts and retains non-equivalent implicit branch gates",()=>{
    for(const [registry,ids] of [[curveAtlasRegistry,["antiparallelogram-crossed-midpoint","mixed-cissoid-cubic","toroid-ellipse-outward","torpedo-three-motions","brocard-conic-two","swimming-dog-equal-speed","cyclic-concentric-envelope","glissette-ellipse-rod","circular-mirror-anamorphosis","hanging-chain-bessel-mode","elastic-catenary-hooke"]],
      [surfaceAtlasRegistry,["axoid-rotation-cone","maximal-attraction-dipole","seifert-hopf-annulus","paraboloidal-coordinate-sheet"]]] as const){
      for(const id of ids){
        const e=registry.get(id)!;
        expect(checkAtlasRepresentation(registry.mode,e,e.representations[e.canonicalRepresentation]!,atlasParameters(e)),id).toEqual({available:true});
        if(registry.mode==="curve"){
          const document=createCurveAtlasPreset(id).template;
          const result=sampleGraph2DScene({document,viewport:document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
          expect(result.some(r=>r.artifact.segments.some(seg=>seg.points.length>1)),id).toBe(true);
        }else expect(normalizeSurfaceDocument(createSurfaceAtlasCandidateDocument(id)).ok,id).toBe(true);
      }
    }
    const mixed=curveAtlasRegistry.get("mixed-cissoid-cubic")!;
    expect(checkAtlasRepresentation("curve",mixed,mixed.representations[1]!,atlasParameters(mixed)).available).toBe(false);
    const d=createAtlasImplicitSurfaceDocument("double-torus-thickened-region");
    expect(d.source.domain.kind).toBe("implicit-box");
  });
});

describe("CA-12 / SA-13 newly admitted definitions",()=>{
  it("launches new curve references and retains the unsupported serpentine 2",()=>{
    for(const id of ["alain-juhel-quartic","atriphthaloid-sextic","gaichenkov-translating-line","double-heart-tangent-circles","elastica-jacobi-half","atzema-inverse-caustic","lhospital-reaction-quintic","right-serpentine-one","lemoine-concurrency-septic","skipping-rope-jacobi","circular-coil-flux-line"]){
      expect(createCurveAtlasPreset(id).template.source.objects.length,id).toBeGreaterThan(0);
    }
    expect(curveAtlasRegistry.sourceLinks.find(r=>r.name==="Right serpentine 2")).toMatchObject({status:"related_example",atlasIds:["right-focal-elliptic-example"]});
  });
  it("opens and serializes Costa and both Riemann surface charts using native Real evaluation",()=>{
    for(const id of ["costa-minimal-patch","riemann-finite-lopez-ros","riemann-skew-catenoid"]){
      const d=createSurfaceAtlasCandidateDocument(id),expr=d.source.definition.expressions;
      expect(normalizeSurfaceDocument(JSON.parse(JSON.stringify(d))).ok,id).toBe(true);
      for(const source of Object.values(expr)){
        const f=compileExpression(source,["u","v"]).fn;expect(f,id).toBeTruthy();expect(Number.isFinite(f!({u:.23,v:.31})),id).toBe(true);
      }
    }
  });
});
