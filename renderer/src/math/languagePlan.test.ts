import { it, expect } from "vitest";
import { planLanguage } from "../../../packages/core/src/languagePlan";
import { validRequest } from "../../../packages/core/src/mathExecution";
const add = 'M3DSceneAdd["ball",Sphere[{0,0,0},1]]';
const revision = { expectedRevision: "r1", currentRevision: "r1" };
it("L06-A/B stages only explicit write intent and walks every held action", () => {
  const before = Object.freeze({ ...revision });
  const p = planLanguage("D[x^2,x];Graphics3D[Sphere[]];" + add, before);
  expect(p.status).toBe("ready");
  expect(p.staged).toHaveLength(1);
  expect(p.steps.filter((s) => !s.depth).map((s) => s.effect)).toEqual(["pure", "preview", "document"]);
  expect(p.steps[0].binders).toEqual(["x"]);
  expect(before).toEqual(revision);
  for (const s of [
    'Button["x",Unknown[1]]',
    'D[Get["file"],x]',
    'Plot[Run["x"],{x,0,1}]',
    'Needs["mod"]',
    "D[" + add + ",x]",
  ]) {
    const q = planLanguage(add + ";" + s, revision);
    expect(q.diagnostics.map((d) => d.code)).toContain("LANG009");
    expect(q.staged).toEqual([]);
    expect(q.payload).toBeUndefined();
  }
});
it("L06-C/E keeps unavailable engines out and only emits admitted typed requests", () => {
  const s = "D[x^3+1,x]";
  expect(planLanguage(s).status).toBe("ready");
  expect(planLanguage(s, { provider: "sage" }).status).toBe("blocked");
  for (const provider of ["sage", "wolfram", "python"] as const) {
    const policy = {
      provider,
      available: { [provider]: true },
      allowExternal: true,
      domain: "real" as const,
    };
    const p = planLanguage(s, policy);
    expect(p.status).toBe("ready");
    expect(validRequest(provider, p.payload!)).toBe(true);
    expect(p.payload).toEqual({ domain: "real", method: "differentiate", rows: [["1", "0", "0", "1"]] });
    for (const expr of [add, "Sphere[]", "D[x^3,{x,2}]", "D[x^17,x]", "D[Sin[x],x]", "D[Sin[x],x];D[x,x]"])
      expect(planLanguage(expr, policy).payload).toBeUndefined();
  }
});
it("L06-D cancels and rejects outdated or oversized plans atomically", () => {
  expect(planLanguage(add, { ...revision, signal: AbortSignal.abort() }).status).toBe("cancelled");
  expect(planLanguage(add, { ...revision, generation: 2, currentGeneration: () => 3 }).status).toBe("stale");
  for (const limits of [{ work: 8 }, { output: 40 }, { memory: 100 }, { ms: 0 }]) {
    const p = planLanguage(add + ";Sin[Cos[Sin[1]]]", { ...revision, limits });
    expect(p.staged).toEqual([]);
    expect(p.diagnostics.at(-1)?.code).toBe("LANG010");
  }
});
it("reports LANG001 through LANG010 on the roadmap examples", () => {
  [
    "Plot[x,{x,0,1}",
    "Sin[1,2]",
    "Plot[x,{x,0,1},Foo->1]",
    "f[x__]:=x",
    "{1,2}[[3]]",
    "LinearSolve[{{1,1},{2,2}},{1,3}]",
    "NotebookPut[Notebook[{}]]",
    add,
    'Import["a"]',
    "(".repeat(100),
  ].forEach((s, i) => {
    const p = planLanguage(s);
    expect(p.diagnostics[0]?.code, s).toBe("LANG" + String(i + 1).padStart(3, "0"));
    expect(p.status).toBe("blocked");
  });
});
import { commandRegistry } from "../../../packages/core/src/languageRegistry";
import { runLanguageCommand } from "../../../packages/core/src/nativeCommands";
it("plans and runs every declared example and respects native iterator limits", () => {
  const examples = commandRegistry.filter((entry) => entry.handler);
  expect(examples.length).toBeGreaterThanOrEqual(71);
  for (const entry of examples) {
    expect(planLanguage(entry.example).status, entry.head).toBe("ready");
    expect(() => runLanguageCommand(entry.example), entry.head).not.toThrow();
  }
  for (const s of ["D[x,{x,5}]", "D[y,y]", "Simplify[x,y>0]"]) expect(planLanguage(s).status).toBe("blocked");
  expect(runLanguageCommand("Rational[2,4]+.5")).toBe(1);
});
