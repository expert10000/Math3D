import {describe,it,expect} from "vitest";
import {ARCHITECTURE_DEPENDENCY_GRAPH as graph, ARCHITECTURE_NATIVE_SOURCE_IDS as S,
  MATHEMATICAL_INTRINSIC_OPERATORS as I, exploreArchitectureDependencies,createArchitectureDependencyGraph,
  type ArchitectureDependencyGraph} from "@math3d/core";
const cap=(id:string)=>`capability:${id}`;
describe("MK-ARCH-06 dependency graph",()=>{
  it("traverses reviewed prerequisites and excludes conceptual architecture arrows",()=>{
    const result=exploreArchitectureDependencies(graph,I.laplaceBeltrami,{direction:"prerequisites",kinds:["requires"],depth:3,maxNodes:24});
    expect(result.nodes.map(n=>n.id)).toEqual(expect.arrayContaining([cap(I.connection),cap(S.metric),cap(S.parametric),cap(S.automaticDifferentiation)]));
    expect(result.edges.every(e=>e.kind==="requires"&&!!e.evidence)).toBe(true);
    expect(result.nodes.every(n=>n.kind==="capability")).toBe(true);
    expect(result).toEqual(exploreArchitectureDependencies(graph,I.laplaceBeltrami,{direction:"prerequisites",kinds:["requires"],depth:3,maxNodes:24}));
  });
  it("navigates incoming and implementation/provider relationships separately",()=>{
    expect(exploreArchitectureDependencies(graph,S.metric,{direction:"dependents",kinds:["requires"],depth:2,maxNodes:24}).nodes.map(n=>n.id)).toContain(cap(I.laplaceBeltrami));
    expect(exploreArchitectureDependencies(graph,I.laplaceBeltrami,{direction:"prerequisites",kinds:["declares-implementation","declares-provider"],depth:2,maxNodes:24}).nodes.map(n=>n.kind)).toEqual(["capability","implementation","provider"]);
  });
  it("bounds cyclic and wide fixtures and diagnoses unknown references",()=>{
    const fixture:ArchitectureDependencyGraph={nodes:["a","b","c"].map(id=>({id:cap(id),title:id,kind:"capability"})),
      edges:[["a","b"],["b","a"],["a","c"]].map(([from,to])=>({from:cap(from!),to:cap(to!),kind:"requires",reason:"fixture"}))};
    const result=exploreArchitectureDependencies(fixture,"a",{direction:"prerequisites",kinds:["requires"],depth:5,maxNodes:2});
    expect(result.nodes.map(n=>n.id)).toEqual([cap("a"),cap("b")]);expect(result.truncated).toBe(true);
    expect(()=>createArchitectureDependencyGraph([], [{dependent:"bad",prerequisite:"unknown",reason:"fixture"}])).toThrow(/Unknown/);
  });
});
