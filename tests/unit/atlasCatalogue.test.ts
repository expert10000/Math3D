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
    expect(curveAtlasRegistry.sourceLinks.some(x=>x.status==="construction_operator_review")).toBe(true);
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
  });
});
