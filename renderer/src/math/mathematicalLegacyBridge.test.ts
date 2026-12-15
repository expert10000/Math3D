import { describe, expect, it } from "vitest";
import { prepareMathExpressionWithPortableAst as bridge, prepareMathExpression,
  applyGraph2DAuthoring, createEmptyGraph2DDocument, parseGraph2DDocument, serializeGraph2DDocument,
  sampleGraph2DExplicit, parseSurfaceDocument, serializeSurfaceDocument } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { compileSurfaceCoordinate } from "./surfaceExpressions";
import { bakeParamSurface } from "./bakeSurface";
import { adaptSurfaceDefinition } from "../surfaceAnalysis/infrastructure";
import { SurfaceDocumentAdapter, surfaceDocumentFromLegacyDefinition } from "../surfaceAnalysis/surfaceDocumentAdapter";

describe("MK-A07 legacy expression translator",()=>{
  it("defaults to legacy, preserves exact saved source and legacy numeric evaluator",()=>{
    const source=" 2*x + 1 ";
    const off=bridge(source,"graph",["x"]);
    const on=bridge(source,"graph",["x"],true);
    expect(off.mode).toBe("legacy");
    expect(off.portable).toBeUndefined();
    expect(on.mode).toBe("portable-inspection");
    expect(on.legacy.ast?.source).toBe(source);
    expect(on.legacy.evaluate?.({x:3})).toEqual(off.legacy.evaluate?.({x:3}));
    expect(on.portable?.ast.root).toMatchObject({kind:"add",args:[{kind:"multiply"},{kind:"decimal",value:"1"}]});
  });
  it("distinguishes Graph base-10 log and Real natural log",()=>{
    const g=bridge("log(100)","graph",[],true), r=bridge("log(e)","real",[],true);
    expect(g.portable?.ast.root).toMatchObject({kind:"call",name:"log10"});
    expect(r.portable?.ast.root).toMatchObject({kind:"call",name:"ln"});
    expect(g.legacy.evaluate?.({}).value).toBe(2);
    expect(r.legacy.evaluate?.({}).value).toBe(1);
    expect(r.portable?.ast.root).toMatchObject({args:[{kind:"decimal",value:String(Math.E)}]});
  });
  it("never promotes rounded legacy numbers to exact values",()=>{
    const r=bridge("9007199254740993","graph",[],true);
    expect(r.portable?.ast.root).toEqual({kind:"decimal",value:"9007199254740992"});
    expect(r.legacy.ast?.source).toBe("9007199254740993");
  });
  it.each(["-x^2","2^-x","x/2/3","sin(x)+cos(x)","x^2^3","sqrt(x)"])("preserves Graph preview for %s",source=>{
    const a=bridge(source,"graph",["x"],true);
    expect(a.mode).toBe("portable-inspection");
    for(const x of [-2,-1,0,1,2]) expect(a.legacy.evaluate?.({x})).toEqual(prepareMathExpression(source,"graph",["x"]).evaluate?.({x}));
  });
  it("respects legacy Real implicit multiplication without broadening Graph syntax",()=>{
    expect(bridge("2x+3(x+1)","real",["x"],true).mode).toBe("portable-inspection");
    expect(bridge("2x","graph",["x"],true).mode).toBe("invalid");
  });
  it.each([["sec(x)","graph"],["tau+x","graph"],["min(x,2)","real"],["1e-300","graph"]] as const)("explicitly falls back for %s", (source,profile)=>{
    const a=bridge(source,profile,["x"],true);
    expect(a.mode).toBe("legacy-fallback");
    expect(a.reason).toBeTruthy();
    expect(a.portable).toBeUndefined();
    expect(a.legacy.evaluate?.({x:1})).toEqual(prepareMathExpression(source,profile,["x"]).evaluate?.({x:1}));
  });
  it("does not turn a rejected legacy expression into an accepted one",()=>{
    const a=bridge("foo(x)","graph",["x"],true);
    expect(a.mode).toBe("invalid");
    expect(a.legacy.error).toBeTruthy();
    expect(a.portable).toBeUndefined();
  });
  it("does not claim complex translation or branch compatibility",()=>{
    expect(bridge("log(z)","complex",["z"],true).mode).toBe("legacy-fallback");
  });
});

describe("MK-A07 Graph and Surface adapter smoke",()=>{
  it("preserves Graph identity, parameter revision, undo/redo, and saved expression through inspection",()=>{
    const adapter=new Graph2DCommandAdapter(createEmptyGraph2DDocument("mka07-graph"));
    const commit=(action:Parameters<typeof applyGraph2DAuthoring>[1])=>adapter.commitScene(applyGraph2DAuthoring(adapter.document(),action),action.type);
    commit({type:"parameter-create",draft:{name:"a",value:1,min:0,max:4,step:0.1,unit:""}});
    commit({type:"create",draft:{label:"Line",expression:"a*x+1",domain:{min:-2,max:2,includeMin:true,includeMax:true},style:{visible:true,color:"#2563eb",lineWidth:2,lineStyle:"solid"}}});
    const before=adapter.document(), object=before.source.objects[0]!;
    if(object.kind!=="explicit-cartesian")throw Error("fixture");
    const saved=serializeGraph2DDocument(before);
    const originalSample=sampleGraph2DExplicit({ast:object.expression.ast,domain:object.domain,viewport:before.display.viewport,width:400,height:300,policy:before.display.sampling,variables:{a:1}});
    expect(bridge(object.expression.source,"graph",["a","x"],true).mode).toBe("portable-inspection");
    expect(serializeGraph2DDocument(adapter.document())).toBe(saved);
    const replaySample=sampleGraph2DExplicit({ast:object.expression.ast,domain:object.domain,viewport:before.display.viewport,width:400,height:300,policy:before.display.sampling,variables:{a:1}});
    expect(originalSample.segments.length).toBeGreaterThan(0);
    expect(replaySample.segments).toEqual(originalSample.segments);
    commit({type:"parameter-value",name:"a",value:2});
    const after=adapter.document();
    expect(after.identity.revision).toBe(before.identity.revision+1);
    expect(after.source.objects[0]?.id).toBe(object.id);
    expect(adapter.undo()?.identity.structuralHash).toBe(before.identity.structuralHash);
    expect(adapter.redo()?.identity.structuralHash).toBe(after.identity.structuralHash);
    const reopened=parseGraph2DDocument(serializeGraph2DDocument(adapter.document()));
    expect(reopened.source.objects[0]).toEqual(object);
    expect(reopened.identity).toEqual(adapter.document().identity);
    expect(bridge(object.expression.source,"graph",["a","x"],false).legacy.evaluate?.({a:2,x:3}).value).toBe(7);
    commit({type:"edit",objectId:object.id,draft:{label:"Line",expression:"sec(x)",domain:object.domain,style:{visible:true,color:"#2563eb",lineWidth:2,lineStyle:"solid"}}});
    const fallbackBytes=serializeGraph2DDocument(adapter.document());
    expect(bridge("sec(x)","graph",["a","x"],true).mode).toBe("legacy-fallback");
    expect(serializeGraph2DDocument(adapter.document())).toBe(fallbackBytes);
    expect(parseGraph2DDocument(fallbackBytes).source.objects[0]).toMatchObject({id:object.id,expression:{source:"sec(x)"}});
  });
  it("preserves the parametric torus coordinate evaluation, mesh, source text and revision",()=>{
    const expressions={x:"(2+cos(v))*cos(u)",y:"(2+cos(v))*sin(u)",z:"sin(v)"};
    const definition=adaptSurfaceDefinition({id:"mka07-torus",revision:1,label:"Torus",representation:"parametric",familyId:"custom",expressions,
      domain:{kind:"parameter",u:{min:0,max:2*Math.PI,periodic:true},v:{min:0,max:2*Math.PI,periodic:true}}});
    const adapter=new SurfaceDocumentAdapter(surfaceDocumentFromLegacyDefinition(definition));
    const before=adapter.document(), bytes=adapter.serialize();
    const bake=()=>bakeParamSurface({surfaceId:"custom",domain:{uMin:0,uMax:2*Math.PI,vMin:0,vMax:2*Math.PI},resolution:16,label:"Torus",
      customX:expressions.x,customY:expressions.y,customZ:expressions.z});
    const baked=bake();
    for(const source of Object.values(expressions)){
      const b=bridge(source,"real",["u","v"],true);
      expect(b.mode).toBe("portable-inspection");
      const coord=compileSurfaceCoordinate(source,()=>NaN);
      for(const u of [0,1,Math.PI])for(const v of [0,1,Math.PI])
        expect(b.legacy.evaluate?.({u,v}).value).toBe(coord(u,v));
    }
    const afterBake=bake();
    expect("mesh" in baked && "mesh" in afterBake).toBe(true);
    if("mesh" in baked && "mesh" in afterBake) {
      expect(baked.mesh.positions.length).toBeGreaterThan(0);
      expect(baked.mesh.positions.every(Number.isFinite)).toBe(true);
      expect(afterBake.mesh.positions).toEqual(baked.mesh.positions);
    }
    expect(adapter.serialize()).toBe(bytes);
    expect(parseSurfaceDocument(serializeSurfaceDocument(before))).toEqual(before);
    adapter.commitSource({...before.source,definition:{...before.source.definition,expressions:{...expressions,x:"(3+cos(v))*cos(u)"}}});
    const changed=adapter.document();
    expect(changed.identity.revision).toBe(before.identity.revision+1);
    expect(changed.identity.id).toBe(before.identity.id);
    expect(adapter.undo().identity.structuralHash).toBe(before.identity.structuralHash);
    expect(adapter.redo().identity.structuralHash).toBe(changed.identity.structuralHash);
    expect(SurfaceDocumentAdapter.parse(adapter.serialize()).document()).toEqual(adapter.document());
  });
});
