import { it, expect, vi } from "vitest";
import { createLanguageSession } from "@math3d/core";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { stageProgram, completeProgram } from "./commandProgram";
function scene(): SceneOwner {
  return { objects: [], datasets: [], selectedObjectId: null, locked: new Set(), apply: vi.fn() };
}
it("keeps a candidate private through cancellation, expiry, stale definitions and owner failure", () => {
  const owner = scene(),
    base = createLanguageSession(),
    signal = new AbortController();
  const p = stageProgram(base, completeProgram, owner, "typed", { signal: signal.signal });
  signal.abort();
  expect(() => p.commit(base, owner)).toThrow(/LANG010/);
  expect(() => stageProgram(base, completeProgram, owner, "typed", { deadline: 0 })).toThrow(/LANG010/);
  const q = stageProgram(base, completeProgram, owner);
  expect(() => q.commit(base.fork(), owner)).toThrow(/LANG008/);
  expect(() => q.commit(base, { ...owner, apply: () => false })).toThrow(/rejected/);
  expect(owner.apply).not.toHaveBeenCalled();
  expect(base.run("1").bindings).toEqual([]);
});
it("commits one frozen receipt with a typed result, independent of editor", () => {
  const base = createLanguageSession(),
    owner = scene();
  const p = stageProgram(base, completeProgram, owner);
  const { record, session } = p.commit(base, owner);
  expect(record.result.value.kind).toBe("Graphics");
  expect(record.result.bindings.at(-1)).toEqual({ name: "w", display: "9" });
  expect(Object.isFrozen(record.result.bindings[0])).toBe(true);
  expect(() => p.commit(base, owner)).toThrow();
  expect(owner.apply).toHaveBeenCalledOnce();
  const hashes = (["typed", "notebook", "cli"] as const).map(
    (origin) => stageProgram(session, "w", owner, origin).commit(session).record.resultHash,
  );
  expect(new Set(hashes).size).toBe(1);
});
