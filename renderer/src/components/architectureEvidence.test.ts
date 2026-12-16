import {describe,it,expect} from "vitest";
import {compareArchitectureReference,qualifyArchitectureEvidence,architectureEvidenceSource,evidenceRevision} from "./architectureEvidence";
describe("ARCH-09 independent evidence",()=>{
  it("checks structural exact and tolerance comparisons and rejects malformed values",()=>{
    expect(compareArchitectureReference({roots:[-1,1]},{roots:[-1,1]},0,"1").outcome).toBe("pass");
    expect(compareArchitectureReference({x:1},{x:1.00001},1e-4,"m").outcome).toBe("pass");
    expect(compareArchitectureReference({x:1},{x:1.01},1e-4,"m")).toMatchObject({outcome:"fail",tolerance:1e-4,units:"m"});
    expect(compareArchitectureReference({x:1},{x:null},0,"1").outcome).toBe("inconclusive");
    expect(compareArchitectureReference([1],[1,2],0,"1").outcome).toBe("fail");
  });
  it("does not promote catalogue, missing revisions, or stale evidence",()=>{
    const a="a".repeat(40),b="b".repeat(40);
    expect(evidenceRevision(architectureEvidenceSource("quadratic",1,a))).toBe(a);
    expect(qualifyArchitectureEvidence("catalogued",a,a)).toBe("catalogued");
    expect(qualifyArchitectureEvidence("pass",a,b)).toBe("stale");
    expect(qualifyArchitectureEvidence("pass",null,b)).toBe("unbound");
    expect(qualifyArchitectureEvidence("pass",a,a)).toBe("pass");
    expect(qualifyArchitectureEvidence("fail",null,b)).toBe("fail");
    expect(qualifyArchitectureEvidence("inconclusive",a,a)).toBe("inconclusive");
  });
});
