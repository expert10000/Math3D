import { it, expect } from "vitest";
import {
  createLanguageSession,
  planLanguage,
  portableProgram,
  readPortableProgram,
  runNotebook,
} from "@math3d/core";
it("L35 checks nested calls even under held and specialized front ends", () => {
  for (const s of [
    'Hold[Run["x"]]',
    'Button["x",Get["p"]]',
    'NotebookPut[Notebook[{Cell[URLRead["x"],"Text"]}]]',
  ]) {
    expect(planLanguage(s).diagnostics[0].code).toBe("LANG009");
    expect(() => portableProgram(s)).toThrow(/LANG009/);
    expect(() => runNotebook(s, null, 0, "n")).toThrow(/LANG009/);
  }
  expect(() => readPortableProgram('{"__proto__":{}}')).toThrow();
  expect(() => readPortableProgram(" ".repeat(65537))).toThrow(/limit/);
});
it("L35 discards stale or cancelled work before committing earlier assignments", () => {
  const s = createLanguageSession();
  s.run("a=7");
  for (const bad of ["IdentityMatrix[100]", "Range[10000]", "f[x_]:=f[x];f[1]", "(".repeat(200)]) {
    expect(() => s.run("a=5;" + bad)).toThrow(/LANG010/);
  }
  const controller = new AbortController();
  expect(() => s.run("a=5;2+3", { signal: controller.signal, onDispatch: () => controller.abort() })).toThrow(
    /LANG010/,
  );
  let generation = 1;
  expect(() =>
    s.run("a=8;2+4", { generation, currentGeneration: () => generation, onDispatch: () => generation++ }),
  ).toThrow(/LANG008/);
  expect(s.run("a").value).toMatchObject({ display: "7" });
});
