import { expect, it } from "vitest";
import { runNotebook, readNotebook, replayNotebook, createLanguageSession } from "@math3d/core";
import { languageFixtures } from "@math3d/core/languageFixtures";
it("L34 creates and edits inert string cells and verifies historical receipts", () => {
  const a = runNotebook('nb=NotebookPut[Notebook[{Cell["Radius study","Title"]}]]', null, 0, "a");
  const b = runNotebook('NotebookWrite[nb,Cell["Note","Text"]]', a.after, 1, "b");
  const c = runNotebook(
    'NotebookWrite[nb,Cell["Edited","Text"]]',
    { ...b.after, cursor: 1, replace: true },
    2,
    "c",
  );
  expect(c.after.cells.map((x) => x.text)).toEqual(["Radius study", "Edited"]);
  expect(c.after.cursor).toBe(2);
  expect(b.after.cells[1].text).toBe("Note");
  expect(Object.isFrozen(b.after.cells)).toBe(true);
  expect(() => runNotebook(b.source, b.after, 1, "a")).toThrow(/Stale/);
  expect(() => runNotebook('NotebookWrite[other,Cell["A","Text"]]', b.after, 2, "b")).toThrow();
  expect(() => replayNotebook({ ...c, source: a.source })).toThrow(/changed/);
  expect(readNotebook(JSON.stringify([a, b, c])).map(replayNotebook)).toEqual([a, b, c]);
});
it.each(languageFixtures.slice(-3))("L34 qualifies $id separately from headless execution", (f) => {
  expect(() => createLanguageSession().run(f.input)).toThrow(/LANG007/);
  expect(runNotebook(f.input, null, 0, f.id).after.cells).toHaveLength(1);
});
