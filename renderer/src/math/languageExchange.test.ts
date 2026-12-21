import { expect, it } from "vitest";
import { portableProgram, readPortableProgram, createLanguageSession } from "@math3d/core";
it("L33 round trips arithmetic and graphics without running during read", () => {
  for (const source of ["2+3", "a=2;Plot[a*x,{x,0,1}]"]) {
    const out = portableProgram(source);
    const opened = readPortableProgram(JSON.stringify(out));
    expect(out.lossless).toBe(true);
    expect(createLanguageSession().run(opened.source).value).toEqual(
      createLanguageSession().run(source).value,
    );
  }
});
it("L33 preserves the original and refuses implicit scene references, effects and modified exports", () => {
  const original = 'M3DSceneSet["box","Width"->3];M3DSelect["box"]';
  const out = portableProgram(original, ["toolbar"]);
  expect(out.lossless).toBe(false);
  expect(out.omissions.length).toBeGreaterThanOrEqual(3);
  expect(out.source).toBe("");
  expect(out.original).toBe(original);
  expect(() => readPortableProgram(JSON.stringify(out))).toThrow(/Unresolved/);
  expect(
    readPortableProgram(JSON.stringify(out), ["new"], new Map([["box", "new"]])).resolved[0].target,
  ).toBe("new");
  expect(() => readPortableProgram(JSON.stringify({ ...out, source: "2+2" }))).toThrow(/changed/);
});

it("L33 withholds a plot with an unsupported option and all dependent source", () => {
  const data = portableProgram("p=Plot[x,{x,0,1},BadOption->True];p");
  expect(data.source).toBe("");
  expect(data.lossless).toBe(false);
  expect(data.omissions.length).toBeGreaterThan(0);
});
