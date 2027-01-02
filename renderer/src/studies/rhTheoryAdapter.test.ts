import { expect, it } from "vitest";
import { createRHProofExplorerReference } from "@math3d/core";
import { readRHTheorySnapshot } from "./rhTheoryAdapter";

it("links canonical pinned checksums and rejects dangling prerequisites", () => {
  const pin = (chapterId: string) => createRHProofExplorerReference({
    repository: "example/theory", revision: "a".repeat(40), volume: "I", chapterId,
    leanSource:{path:"Lean/Source.lean",sha256:"b".repeat(64)},
    chapterCertificate:{path:"receipts/Source.json",sha256:"c".repeat(64)},
  });
  const a = pin("A01"), b = pin("A02");
  const first = {reference:a,prerequisites:[]}, second = {reference:b,prerequisites:[a.checksum]};
  const snapshot = {format:"math3d.rh-theory-snapshot",version:1,entries:[first,second]};
  expect(readRHTheorySnapshot(snapshot)).toEqual([first,second]);
  expect(readRHTheorySnapshot({...snapshot,entries:[second]})).toBeNull();
});
