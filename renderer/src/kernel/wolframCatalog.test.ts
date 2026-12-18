import {it,expect} from "vitest";
import {capabilities} from "@math3d/core/mathExecution";
import {defaults,local} from "./mathRuntime";
import {wolframCatalog} from "./wolframCatalog";
it("derives exact examples from the same supported methods and explains unavailable routes",()=>{
  const denied=wolframCatalog(defaults,local);
  expect(denied.map(p=>p.method)).toEqual(capabilities.wolfram);
  expect(denied.every(p=>p.exact&&p.reason?.includes("offline"))).toBe(true);
  const policy={...defaults,offline:false};
  expect(wolframCatalog(policy,local).every(p=>!!p.reason)).toBe(true);
  const runtime={...local,wolfram:{available:true,version:"15.0"}};
  const rows=wolframCatalog(policy,runtime,{method:"inverse",domain:"real",rows:[["1","2"]]});
  expect(rows.find(p=>p.method==="inverse")?.reason).toContain("shape");
  expect(rows.find(p=>p.method==="solve")?.reason).toBeNull();
});
