import {it,expect} from "vitest";
import {operationCoverage,derivativeProfiles} from "./operationCoverage";
import {SCIENTIFIC_OPERATION_BINDINGS as bindings} from "../scientificOperationBindings";
it("accounts for partial descriptors, specialist workers and every provider pair",()=>{
  const {scientific,portable,specialist}=operationCoverage();
  expect(scientific).toHaveLength(140);
  expect(scientific.filter(x=>x.schema==="partial")).toHaveLength(63);
  expect(scientific.every(x=>!!(x.method||x.excluded))).toBe(true);
  expect(portable).toHaveLength(100);
  expect(portable.every(x=>!!(x.excluded || x.implementation && (x.checker||x.unchecked)))).toBe(true);
  expect(specialist).toHaveLength(30);
});
it("fails on duplicate aliases and missing or stale implementations",()=>{
  expect(()=>operationCoverage(bindings,[...derivativeProfiles,derivativeProfiles[0]])).toThrow();
  const copy={...bindings}, id="mesh.normals.compute";
  copy[id]={...copy[id],implementationId:"stale"};
  expect(()=>operationCoverage(copy)).toThrow();
  delete copy[id];
  expect(()=>operationCoverage(copy)).toThrow();
});
