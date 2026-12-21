import { it, expect } from "vitest";
import { runLanguageCommand as run } from "../../../packages/core/src/nativeCommands";
import { scienceCommands } from "../../../packages/core/src/languageScience";
const sci = (s: string) => run(s) as { data: any; evidence: any; precision: string };
it("runs each admitted family through the session", () => {
  for (const [head, [, args]] of scienceCommands)
    expect(sci(head + "[" + args + "]").evidence.source).toBe(head + "[" + args + "]");
});
it("L37 checks Hermitian residuals, complex adjoints and the independent exponential", () => {
  const e = sci("Eigensystem[{{2,1},{1,2}}]");
  expect(e.data[0][0]).toBeCloseTo(3);
  expect(e.data[0][1]).toBeCloseTo(1);
  expect(e.evidence.residual).toBeLessThan(1e-12);
  expect(run("Tr[PauliMatrix[2] . ConjugateTranspose[PauliMatrix[2]]]")).toBe(2);
  expect(sci("MatrixExp[DiagonalMatrix[{0,1}]]").data[1][1][0]).toBeCloseTo(Math.E);
  expect(() => run("Eigenvectors[{{1,1},{0,1}}]")).toThrow();
});
it("L38 preserves basis, purity, trace and norm", () => {
  expect(sci("M3DDensityMatrix[{1,0}]").data[0][0]).toEqual([1, 0]);
  expect(sci("M3DPartialTrace[M3DDensityMatrix[{1/Sqrt[2],0,0,1/Sqrt[2]}],2,2]").evidence.purity).toBeCloseTo(
    0.5,
  );
  expect(sci("M3DEvolveState[PauliMatrix[1],{1,0},Pi/2]").data.probabilities[1]).toBeCloseTo(1);
  expect(() => run("M3DDensityMatrix[{1,1}]")).toThrow();
  expect(() => run("M3DPartialTrace[DiagonalMatrix[{2,-1,0,0}],2,1]")).toThrow();
});
it("L39 separates Born probabilities and reproducible counts", () => {
  const m = "M3DMeasure[M3DDensityMatrix[{1,0}],1,0,123,42]";
  expect(sci(m).data.probabilities).toEqual([0.5, 0.5]);
  expect(sci(m).data).toEqual(sci(m).data);
  expect(sci("M3DQubitChannel[M3DDensityMatrix[{1,0}],3,1,0]").data[1][1][0]).toBeCloseTo(0.5);
  expect(() => run("M3DQubitChannel[M3DDensityMatrix[{1,0}],3,2,0]")).toThrow();
});
it("L40 checks Bell signs, white noise thresholds and simulated pair moments", () => {
  const b = "M3DDensityMatrix[{1/Sqrt[2],0,0,1/Sqrt[2]}]";
  for (const p of [0, 1 / 3, 1 / Math.sqrt(2), 1]) {
    const r = p + "*" + b + "+(1-" + p + ")*IdentityMatrix[4]/4";
    expect(run("M3DCHSHMaximum[" + r + "]")).toBeCloseTo(2 * Math.SQRT2 * p);
    expect(run("M3DConcurrence[" + r + "]")).toBeCloseTo(Math.max(0, (3 * p - 1) / 2));
  }
  expect(run("Tr[" + b + " . KroneckerProduct[PauliMatrix[2],PauliMatrix[2]]]")).toBeCloseTo(-1);
  const a = sci("M3DPairTomography[" + b + ",1024,73]");
  expect(a.data.counts).toHaveLength(9);
  expect(a.data.moments).toHaveLength(15);
});
it("L41 checks integer identities without converting through floating point", () => {
  expect(sci("GCD[-84,30]").data).toBe("6");
  expect(sci("LCM[84,30]").data).toBe("420");
  expect(sci("LCM[0,0]").data).toBe("0");
  expect(sci("GCD[9007199254740993,3]").data).toBe("3");
  expect(() => run("GCD[1.2,2]")).toThrow();
});
it("L42 computes canonical sphere and torus homology and refuses open faces", () => {
  const torus =
    "{" +
    Array.from({ length: 7 }, (_, i) => [1, 2].map((j) => "{" + [i, (i + j) % 7, (i + 3) % 7] + "}"))
      .flat()
      .join(",") +
    "}";
  expect(sci("M3DBettiNumbers[" + torus + "]").data).toEqual([1, 2, 1]);
  expect(sci("M3DEulerCharacteristic[" + torus + "]").data).toBe(0);
  const sphere = "{{0,1,2},{0,1,3},{0,2,3},{1,2,3}}";
  expect(sci("M3DBettiNumbers[" + sphere + "]").data).toEqual([1, 0, 1]);
  expect(sci("M3DEulerCharacteristic[" + sphere + "]").data).toBe(2);
  expect(() => run("M3DHomology[{{0,1,2}}]")).toThrow();
});
it("L43 returns exact derivatives with a declared Cartesian order", () => {
  expect(sci("Grad[x^2+y^2+z^2,{x,y,z}]").data.map((v: string) => v.replaceAll(" ", ""))).toEqual([
    "(2*x)",
    "(2*y)",
    "(2*z)",
  ]);
  expect(sci("Div[{x,y,z},{x,y,z}]").data).toBe("3");
  expect(sci("Curl[{-y,x,0},{x,y,z}]").data).toEqual(["0", "0", "2"]);
  expect(sci("Laplacian[x^2+y^2+z^2,{x,y,z}]").data).toBe("6");
  expect(() => run("Grad[x,{x,z,y}]")).toThrow();
});
import { torusSweep, sweepCSV } from "../../../packages/core/src/languageSweep";
it("L44 masks invalid radii, records units, and preserves partial results", () => {
  const t = sci("M3DTorusSweep[1,4,1,7]").data;
  expect(t).toEqual(torusSweep(1, 4, 1, 7));
  expect(t.rows[0]).toMatchObject({ valid: false, area: null });
  expect(t.rows[2].area).toBeCloseTo(8 * Math.PI ** 2);
  expect(t.rows[2].outerK).toBeCloseTo(1 / 3);
  expect(t.rows[2].innerK).toBeCloseTo(-1);
  expect(sweepCSV(t)).toContain("area [u^2]");
  const c = new AbortController();
  const p = torusSweep(1, 4, 1, 100, c.signal, (i) => {
    if (i === 4) c.abort();
  });
  expect(p.status).toBe("partial");
  expect(p.rows).toHaveLength(4);
  expect(() => run("M3DTorusSweep[1,4,1,999]")).toThrow();
});
