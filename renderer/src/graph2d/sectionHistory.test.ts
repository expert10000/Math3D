import { it, expect } from "vitest";
import { restoreSection, recordSection, type History } from "./sectionHistory";
import type { CutSource } from "./linkedSections";
const field: CutSource = { kind: "fields", f: "x^2+y^2", g: "1", bound: 2 };
const seed: History = { steps: [field], index: 0, v: 1 };
it("GUX-30 restores bounded history and truncates redo after a fork", () => {
  let state = seed;
  for (let k = 0; k < 70; k++)
    state = recordSection(state, { ...field, g: String(k) });
  expect(state.index).toBe(59);
  const restored = restoreSection(
    JSON.stringify({ ...state, index: 30 }),
    "abc",
  );
  expect(recordSection(restored, field).steps.length).toBe(32);
});
it("GUX-30 rejects malformed rings, invalid indices and cross-document links", () => {
  for (const invalid of [
    { index: 1 },
    {
      steps: [{ kind: "ring", cut: { R: 1, r: 2, h: 1, branch: 0, angle: 0 } }],
    },
    { v: 2 },
    { link: { doc: "other", source: field, id: "circle", hash: "123" } },
  ])
    expect(() =>
      restoreSection(JSON.stringify({ ...seed, ...invalid }), "abc"),
    ).toThrow();
});
