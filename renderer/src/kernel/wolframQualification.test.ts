import { describe, it, expect } from "vitest";
import { readWolframQualification } from "../../../src/main/wolfram/qualificationResult";

describe("D-02 local diagnostic protocol (fixtures only)", () => {
  const record = {kernelVersion:"15.0 fixture",kernelPath:"fixture",system:"fixture",
    arithmetic:"4",largeInteger:"1208925819614629174706177",primitive:"x/2 - Sin[2*x]/4",
    definite:"Pi/2",definiteVerified:true,primitiveVerified:true};
  const line = (override:object = {}) => "MATH3D_D02 " + JSON.stringify({...record,...override});
  it("extracts a single checked record", () => {
    expect(readWolframQualification("banner\r\n" + line())).toEqual(record);
    expect(() => readWolframQualification("banner")).toThrow();
    expect(() => readWolframQualification(line()+"\n"+line())).toThrow();
  });
  it("rejects approximate, unevaluated, malformed or unchecked results", () => {
    for (const bad of [{arithmetic:"4."},{largeInteger:"1208925819614629174706176"},
      {primitive:"Integrate[Sin[x]^2,x]"},{definite:"1.5708"},{primitiveVerified:false},
      {definiteVerified:"true"},{kernelVersion:""},{kernelPath:null}])
      expect(() => readWolframQualification(line(bad))).toThrow();
  });
});
