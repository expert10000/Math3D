import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
function cli(args, status = 0) {
  const r = spawnSync(process.execPath, ["output/math/languageCli.cjs", ...args], { encoding: "utf8" });
  assert.equal(r.status, status, r.stderr + r.stdout.slice(0, 500));
  return JSON.parse(r.stdout);
}
test("plans without frontend or external actions, returns typed exact results", () => {
  assert.equal(cli(["--plan", "D[x^2,x]"]).status, "ready");
  assert.equal(cli(["--evaluate", "NotebookPut[1]"], 1).status, "blocked");
  const {record}=cli(["--evaluate", "w=9;w"]);
  assert.equal(record.result.value.display, "9");
  assert.equal(record.resultHash, "sha256:139ff33f8ff46fd0c51df9f01df06dcae13a0e7bb77c3d2cd0c2236b897f337e");
});
test("previews writes, then opens a saved project in a fresh process without replay", () => {
  const dir = mkdtempSync(join(tmpdir(), "math3d-"));
  try {
    const file = join(dir, "study.json"),
      args = ["--evaluate", "--example"];
    const preview = cli(args);
    assert.equal(preview.status, "preview");
    assert.equal(preview.record, undefined);
    const run = cli([...args, "--apply", "--save", file]);
    assert.equal(run.record.scene.afterHash, preview.afterHash);
    const project = cli(["--open", file]);
    assert.deepEqual(project.records, [run.record]);
    assert.equal(project.source, run.record.source);
    assert.equal(project.boxes[0].params.width, 9);
    assert.equal(project.selectedObjectId, "box1");
    assert.equal(
      cli(["--open", file, "--evaluate", 'M3DSceneSet["box1","Width"->2]']).beforeHash,
      preview.afterHash,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
