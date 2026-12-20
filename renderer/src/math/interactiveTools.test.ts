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
