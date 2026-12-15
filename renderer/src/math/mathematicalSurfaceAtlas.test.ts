import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {ATLAS_SURFACES,ATLAS_METRICS,atlasReferenceUrl,atlasSurfaceReferenceFromSearch,createAtlasReference,createAtlasSurfaceDocument,updateAtlasSurfaceDocument,
  matchAtlasSurfaceDocument,sampleMathematicalSurfaceAtlas,evaluateMathematicalAtlasPoint} from "../../../packages/core/src/mathematicalSurfaceAtlas";
import {parseSurfaceDocument,serializeSurfaceDocument,replaceSurfaceDocumentSource} from "../../../packages/core/src/surfaceDocument";
const near=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const rejects=(f:()=>unknown)=>{let rejected=false;try{f();}catch{rejected=true;}assert.ok(rejected);};
describe("MK-D06 shared native Surface Atlas",()=>{
  it("round trips all seven published reference IDs without accepting remote expressions",()=>{
    for(const preset of ATLAS_SURFACES){
      const r=createAtlasReference(preset.id,preset.defaults,undefined,"H"),url=new URL(atlasReferenceUrl(r));
      assert.equal(url.origin,"https://expert10000.github.io");
      const parsed=atlasSurfaceReferenceFromSearch(url.search);assert.ok(parsed);
      assert.equal(JSON.stringify(parsed),JSON.stringify(r));
      const d=createAtlasSurfaceDocument(parsed,"fixture-"+preset.id);
      assert.equal(matchAtlasSurfaceDocument(d).status,"matched");
      const reopen=parseSurfaceDocument(serializeSurfaceDocument(d));assert.equal(serializeSurfaceDocument(reopen),serializeSurfaceDocument(d));
    }
    for(const s of ["?atlasVersion=2&atlasSurface=torus","?atlasVersion=1&atlasSurface=unknown","?atlasVersion=1&atlasSurface=torus&atlasSurface=sphere",
      "?atlasVersion=1&atlasSurface=torus&atlasExpression=alert(1)","?atlasVersion=1&atlasSurface=torus&atlasP_R=0","?atlasVersion=1&atlasSurface=torus&atlasU=1",
      "?atlasVersion=1&atlasSurface=sphere&atlasP_R=Infinity","?atlasVersion=1&atlasSurface=sphere&atlasMetric=evil","?atlasVersion=1&atlasSurface=sphere&atlasP_R=0x5"])
      rejects(()=>atlasSurfaceReferenceFromSearch(s));
    assert.equal(atlasSurfaceReferenceFromSearch("?ordinary=1"),null);
  });
  it("preserves selection, parameter and map request in deep link",()=>{
    const r=createAtlasReference("torus",{R:3,r:1},[.4,Math.PI],"k2");
    const q=atlasSurfaceReferenceFromSearch(new URL(atlasReferenceUrl(r)).search);assert.ok(q);
    assert.equal(JSON.stringify(q),JSON.stringify(r));
  });
  it("verifies every native catalogue against independent analytical K/H formulas",()=>{
    for(const {id,defaults} of ATLAS_SURFACES){
      const d=createAtlasSurfaceDocument(createAtlasReference(id,defaults)),grid=sampleMathematicalSurfaceAtlas(d,9);
      assert.ok(grid.status==="completed"||grid.status==="partial",id+":"+grid.reason);
      assert.ok(grid.analytical.compared>50,id);assert.equal(grid.analytical.consistent,true,id+":"+JSON.stringify(grid.analytical));
      assert.ok(grid.samples.every(s=>s.mask!=="valid"||ATLAS_METRICS.every(k=>s.values[k]!==null)),id);
      assert.equal(grid.source.structuralHash,d.identity.structuralHash);
      if(id==="sphere"){assert.equal(grid.samples.filter(s=>s.mask==="chart-degenerate").length,18);
        assert.ok(grid.samples.filter(s=>s.mask==="chart-degenerate").every(s=>s.values.K===null&&s.values.area===0));}
      if(id==="cone"){assert.equal(grid.samples.filter(s=>s.mask==="singular").length,9);assert.ok(grid.samples.filter(s=>s.mask==="singular").every(s=>s.values.K===null));}
    }
  });
  it("checks ring torus outer and inner analytical anchors and sign convention",()=>{
    const d=createAtlasSurfaceDocument(createAtlasReference("torus",{R:3,r:1}));
    const outer=evaluateMathematicalAtlasPoint(d,[0,0]),inner=evaluateMathematicalAtlasPoint(d,[0,Math.PI]);
    near(outer.values.K!,.25);near(inner.values.K!,-.5);near(outer.values.H!,-.625);near(inner.values.H!,-.25);
    assert.ok(outer.curvature?.principalDirections);assert.ok(outer.metric?.firstFundamentalForm);
  });
  it("keeps origin metadata and identity across parameter edits; stale formula loses reference qualification",()=>{
    const old=createAtlasSurfaceDocument(createAtlasReference("torus",{R:3,r:1}),"instance"),next=updateAtlasSurfaceDocument(old,createAtlasReference("torus",{R:4,r:1}));
    assert.equal(old.identity.id,next.identity.id);assert.equal(next.identity.revision,old.identity.revision+1);
    assert.ok(old.identity.structuralHash!==next.identity.structuralHash);assert.equal(matchAtlasSurfaceDocument(next).status,"matched");
    const edited=replaceSurfaceDocumentSource(next,{...next.source,definition:{...next.source.definition,expressions:{...next.source.definition.expressions,z:"v"}}});
    assert.equal(matchAtlasSurfaceDocument(edited).status,"edited");rejects(()=>sampleMathematicalSurfaceAtlas(edited,9));rejects(()=>updateAtlasSurfaceDocument(edited,createAtlasReference("torus")));
  });
  it("keeps editor chart open but retains periodic reference information",()=>{
    const d=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const domain=d.source.domain as {u:{periodic:boolean};v:{periodic:boolean}};
    assert.equal(domain.u.periodic,false);assert.equal(domain.v.periodic,false);
    assert.equal(JSON.stringify(d.source.parameters.atlasPeriodic),"[true,true]");
  });
  it("bounds and cancels native atlas sampling without fabricating values",()=>{
    const d=createAtlasSurfaceDocument(createAtlasReference("plane"));
    const limited=sampleMathematicalSurfaceAtlas(d,9,{maxEvaluations:2});assert.equal(limited.status,"limit");
    assert.equal(limited.samples.filter(s=>s.mask==="not-evaluated").length,79);
    const cancelled=sampleMathematicalSurfaceAtlas(d,9,{}, {shouldCancel:()=>true});assert.equal(cancelled.status,"cancelled");
    assert.ok(cancelled.samples.every(s=>s.mask==="not-evaluated"));
    assert.equal(sampleMathematicalSurfaceAtlas(d,33).status,"invalid");
  });
});
