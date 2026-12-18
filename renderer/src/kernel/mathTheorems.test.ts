import {it} from "vitest";
import assert from "node:assert/strict";
import {exploreArchitectureDependencies,ARCHITECTURE_DEPENDENCY_GRAPH} from "@math3d/core";
import {theorems,theoremGraph} from "./mathTheorems";

it("connects each theorem to catalogued capabilities without changing the execution graph",()=>{
  for(const t of theorems)for(const id of t.uses){
    const result=exploreArchitectureDependencies(theoremGraph,id,{direction:"prerequisites",kinds:["requires"],depth:1,maxNodes:24});
    assert.ok(result.edges.some(e=>e.to==="theorem:"+t.id&&e.reason.includes(t.requires)&&e.evidence));
  }
  assert.ok(!ARCHITECTURE_DEPENDENCY_GRAPH.nodes.some(n=>n.kind==="theorem"));
});
