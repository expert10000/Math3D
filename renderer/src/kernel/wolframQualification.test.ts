import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { findWindowsWolframScript, findWolframScript, localWolframArgs } from "../../../src/main/wolfram/localProcess";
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

describe("D-02 WolframScript discovery", () => {
  it("finds versioned installations, skips missing clients and respects standalone precedence", () => {
    const root = mkdtempSync(path.join(tmpdir(), "wolfram-discovery-"));
    const vendor = path.join(root, "Wolfram Research");
    const install = (...parts: string[]) => {
      const file = path.join(vendor, ...parts, "wolframscript.exe");
      mkdirSync(path.dirname(file), {recursive:true});
      writeFileSync(file, "");
      return file;
    };
    try {
      install("Wolfram Engine","preview");
      mkdirSync(path.join(vendor,"Wolfram Engine","16.0","wolframscript.exe"),{recursive:true});
      expect(findWindowsWolframScript([root])).toBeUndefined();
      install("Wolfram Engine","15.9");
      const latest = install("Wolfram Engine","15.10");
      expect(findWindowsWolframScript([root])).toBe(latest);
      expect(localWolframArgs(latest,{})).toEqual(["-local"]);
      const adjacent = path.join(path.dirname(latest), "WolframKernel.exe");
      writeFileSync(adjacent,"");
      expect(localWolframArgs(latest,{})).toEqual(["-local",adjacent]);
      const standalone = install("WolframScript");
      expect(localWolframArgs(standalone,{MATH3D_WOLFRAM_KERNEL:adjacent})).toEqual(["-local",adjacent]);
      expect(() => localWolframArgs(latest,{MATH3D_WOLFRAM_KERNEL:"missing"})).toThrow();
      expect(findWindowsWolframScript([root])).toBe(standalone);
      expect(findWolframScript({ MATH3D_WOLFRAMSCRIPT: '"'+latest+'"' })).toBe(latest);
      expect(findWolframScript({ MATH3D_WOLFRAMSCRIPT: root, PATH: path.dirname(standalone) })).toBeUndefined();
    } finally { rmSync(root,{recursive:true,force:true}); }
  });
});
