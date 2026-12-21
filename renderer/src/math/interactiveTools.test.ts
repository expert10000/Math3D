import { expect, it } from "vitest";
import { runGraphCommand } from "@math3d/core";
import { previewQueue } from "../components/useLatestPreview";
it("validates stepped local plots and coalesces frames even when an older result finishes last", async () => {
  const source = "Manipulate[Plot[Sin[a*x],{x,-Pi,Pi}],{{a,2},1,5,1}]";
  expect(runGraphCommand(source).control?.value).toBe(2);
  expect(runGraphCommand(source, 3).layers).not.toEqual(runGraphCommand(source).layers);
  expect(() => runGraphCommand(source, 1.5)).toThrow();
  for (const spec of ["{a,3,1}", "{{a,6},1,5}", "{a,1,3,0}", "{{a,1.1},1,4,1}"])
    expect(() => runGraphCommand("Manipulate[Plot[a*x,{x,0,1}]," + spec + "]")).toThrow();
  let ready!: () => void;
  const old = new Promise<number>((r) => {
    ready = () => r(1);
  });
  const frames = new Map<number, () => void>();
  let id = 0;
  const queue = previewQueue(
    (cb) => {
      frames.set(++id, cb);
      return id;
    },
    (n) => frames.delete(n),
  );
  const output: number[] = [];
  const push = (v: number) => output.push(v);
  queue.submit(() => old, push, pushError);
  const pending = frames.get(id)!();
  frames.clear();
  for (let i = 2; i <= 50; i++) queue.submit(() => i, push, pushError);
  expect(frames.size).toBe(1);
  await frames.get(id)!();
  ready();
  await pending;
  expect(output).toEqual([50]);
  queue.submit(() => 51, push, pushError);
  queue.clear();
  expect(frames.has(id)).toBe(false);
  function pushError(e: unknown) {
    throw e;
  }
});
import { describePanel, createLanguageSession, localValue, planLanguage, checkValues } from "@math3d/core";
import { languageFixtures } from "../../../packages/core/src/languageFixtures";
it("holds buttons and isolates the local scope for every UI example", () => {
  const session = createLanguageSession();
  session.run("x=7");
  for (const f of languageFixtures.slice(70, 86)) {
    const q = session.run(f.input);
    expect(q.bindings).toEqual([{ name: "x", display: "7" }]);
    expect(q.effects).toEqual([]);
    expect(q.value).toMatchObject({ kind: f.id === "WL071" ? "Graphics" : "Controls" });
  }
  const a = describePanel('DynamicModule[{x=1},Button["Next",x=x+1]]');
  const b = describePanel(a.source);
  if (a.root.kind !== "Button") throw Error();
  expect(a.initial.x).toBe(1);
  a.initial.x = localValue(a.root.rhs, a.initial);
  expect([a.initial.x, b.initial.x]).toEqual([2, 1]);
  const panel = describePanel("Manipulate[a^2,{{a,2},1,4,1}]");
  expect(localValue(panel.output!, { a: 3 })).toBe(9);
  expect(() => checkValues(panel, { a: 2.5 })).toThrow();
});
it("denies hidden writes, unknown callbacks, invalid controls and scope escapes", () => {
  for (const s of [
    'x=1;Button["Go",x=Run["cmd"]]',
    'DynamicModule[{x=1},Button["X",x=Get["x"]]]',
    "Slider[Dynamic[x]]",
    "Manipulate[Set[a,3],{a,0,1}]",
    "Panel[Dynamic[M3DSceneClear[]]]",
    'x=1;Button["Go",x=URLRead["a"]]',
    "Manipulate[b+a,{a,0,1}]",
    "x=1;Slider[Dynamic[x],{1,2,-1}]",
  ]) {
    expect(planLanguage(s).status, s).toBe("blocked");
    expect(() => createLanguageSession().run(s)).toThrow();
  }
});
it("keeps the existing native 3D Manipulate dispatcher in the command session", () => {
  const scene = createLanguageSession().run("Manipulate[Graphics3D[Sphere[{0,0,0},r]],{r,.5,5}]");
  expect(scene.value).toMatchObject({ control: { symbol: "r", value: 0.5 } });
  expect(scene.effects).toEqual([]);
});
