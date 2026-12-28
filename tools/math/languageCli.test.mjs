import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
function cli(args, status = 0) {
  const r = spawnSync(process.execPath, ["output/math/languageCli.cjs", ...args], { encoding: "utf8" });
  assert.equal(r.status, status, r.stderr + r.stdout.slice(0, 500));
  return JSON.parse(r.stdout);
}
test("L45 uses source-bound replay and preserves earlier CLI/Notebook values", () => {
  const request = { version: 1, op: "evaluate", source: "a=1/3;a+1/6" };
  const send = (r, code = 0) => cli(["--api", JSON.stringify(r)], code);
  const answer = send(request);
  assert.equal(answer.status, "exact");
  assert.deepEqual(answer.result, cli(["--evaluate", request.source]).record.result);
  assert.deepEqual(send({ ...request, op: "replay", expected: answer.evidence }), answer);
  assert.equal(
    send({ ...request, source: "1/2", op: "replay", expected: answer.evidence }, 1).status,
    "mismatch",
  );
  assert.equal(send({ ...request, version: 2 }, 1).status, "unsupported");
  assert.equal(send({ ...request, source: "NotebookPut[1]" }, 1).code, "LANG007");
  assert.equal(send({ ...request, source: "0.25" }).status, "approximate");
  assert.equal(send({ version: 1, op: "batch", sources: ["1", "Run[1]"] }, 3).status, "partial");
  assert.equal(cli(["--api", JSON.stringify(request), "--cancel"], 130).status, "cancelled");
  assert.equal(cli(["--api", "{"], 1).code, "LANG001");
});
test("plans without frontend or external actions, returns typed exact results", () => {
  assert.equal(cli(["--plan", "D[x^2,x]"]).status, "ready");
  assert.equal(cli(["--evaluate", "NotebookPut[1]"], 1).status, "blocked");
  const { record } = cli(["--evaluate", "w=9;w"]);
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
test("migration retains original bytes and refuses lossy or overwriting exports", () => {
  const dir = mkdtempSync(join(tmpdir(), "math3d-script-"));
  try {
    const source = join(dir, "input.txt"),
      target = join(dir, "scene.m3dlang");
    const original = "\ufeffclear\r\nadd box as a width=9\r\nselect a\r\n";
    writeFileSync(source, original);
    const args = ["--translate-scene", source, "--export", target];
    const plan = cli(args);
    assert.equal(plan.strict, true);
    assert.equal(readFileSync(source, "utf8"), original);
    assert.equal(readFileSync(target, "utf8"), plan.draft);
    assert.equal(cli(args, 1).status, "error");
    writeFileSync(source, "add sphere as s");
    const blocked = join(dir, "lossy.m3dlang");
    assert.equal(cli([...args.slice(0, 3), blocked], 1).status, "error");
    assert.equal(existsSync(blocked), false);
    writeFileSync(
      source,
      "let f = x^3 - 3*x + 1\nd = differentiate f\nproof = verify d\nroots = solve d\nresult = show d",
    );
    const journey = cli(["--translate-journey", source, "--check"]);
    assert.equal(journey.checked[0].value, "proven");
    assert.deepEqual(journey.checked[1].value, ["-3", "0", "3"]);
    assert.equal(journey.manifest.steps[3].action, "rationalRoots");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("headless controls are inert data and a hidden write is rejected", () => {
  const view = cli(["--evaluate", 'DynamicModule[{a=2},Button["Advance",a=a+1]]']);
  assert.equal(view.record.result.value.kind, "Controls");
  assert.deepEqual(view.record.result.value.initial, { a: 2 });
  assert.equal(view.record.result.value.root.kind, "Button");
  assert.deepEqual(view.record.result.effects, []);
  assert.equal(view.record.scene, null);
  assert.equal(cli(["--evaluate", 'a=1; Button["Run",a=Run["cmd"]]'], 1).status, "blocked");
});
test("scientific programs and reports use typed native receipts without a frontend", () => {
  const value = (source) => cli(["--evaluate", source]).record.result.value;
  assert.equal(value("a=2;f[x_]:=a*x;a=3;Map[f,Range[3]]").display, "{3,6,9}");
  assert.equal(value("Solve[x^2==4,x]").display, "{{x->-2},{x->2}}");
  assert.equal(value("NIntegrate[x^2,{x,0,1}]").evidence.status, "converged");
  assert.equal(value("LinearSolve[{{2,1},{1,2}},{1,0}]").precision, "exact");
  assert.equal(value("M3DReport[Plot3D[x*y,{x,0,1},{y,0,1}]]").evidence.commonSamples, 49);
});
test("MK-N159–162 CLI preserves strategy, shared edge and incomplete evidence", () => {
  const run = (settings) => cli(["--evaluate",
    "M3DMeshDiagnostics[{0,0,0,1,0,0,0,1,0,1,1,0},{0,1,2,1,3,2},{" + settings + "}]",
  ]).record.result.value;
  const sweep = run("10000,0,0"), bvh = run("10000,1,1");
  assert.equal(sweep.data.strategy, "sweep");
  assert.equal(sweep.data.containment, false);
  assert.equal(bvh.data.strategy, "bvh");
  assert.equal(bvh.data.method, bvh.evidence.method);
  assert.deepEqual(bvh.data.pairs, sweep.data.pairs);
  assert.deepEqual(bvh.data.pairs[0].sharedVertices, [1,2]);
  assert.equal(bvh.data.pairs[0].classification, "expected");
  assert.equal(run("1,1,1").data.complete, false);
});
test("MK-N163–166 checks indexed tetrahedron validity and signed volume", () => {
  const r = cli(["--evaluate", "M3DSolidValidity[{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},10000]"]).record.result.value;
  assert.equal(r.data.status, "valid");
  assert.equal(r.data.volume, 1/6);
  assert.equal(r.evidence.method, r.data.method);
});
test("MK-N167–170 preserves empty subtraction as a measured result", () => {
  const mesh = "{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3}";
  const r = cli(["--evaluate", "M3DSolidBoolean[" + mesh + "," + mesh + ",{2,10000}]"]).record.result.value;
  assert.equal(r.data.status, "empty");
  assert.equal(r.data.volume, 0);
  assert.equal(r.data.mesh, null);
  assert.equal(r.data.operation, "difference");
});
test("MK-N171–174 mesh topology command preserves punctures",()=>{
 const r=cli(["--evaluate","M3DMeshTopology[{0,0,0,1,0,0,0,1,0},{0,1,2}]"]).record.result.value;
 assert.equal(r.precision,"exact");
 assert.deepEqual(r.data.betti,[1,0,0]);
 assert.equal(r.data.loops.length,1);
 assert.equal(r.data.method,r.evidence.method);
});
test("MK-N175–178 single triangle exposes boundary turning only",()=>{
 const r=cli(["--evaluate","M3DMeshCurvature[{0,0,0,1,0,0,0,1,0},{0,1,2}]"]).record.result.value;
 assert.equal(r.data.area,.5);
 assert.equal(r.data.vertices[0].gaussian,null);
 assert.equal(r.data.checks[0].boundary,2*Math.PI);
});
test("MK-N179–182 computes the Neumann spectral gap and heat mass",()=>{
 const v=cli(["--evaluate","M3DMeshHeat[{0,0,0,1,0,0,0,1,0},{0,1,2},{0,0.25}]"]).record.result.value;
 assert.ok(Math.abs(v.data.gap-3)<1e-10);
 assert.ok(Math.abs(v.data.total-1)<1e-10);
 assert.equal(v.data.method,v.evidence.method);
});
test("MK-N183–186 returns an edge path with original indices", () => {
  const v=cli(["--evaluate","M3DMeshPath[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}]"]).record.result.value;
  assert.deepEqual(v.data.path,[1,2]);
  assert.equal(v.data.length,Math.SQRT2);
  assert.equal(v.data.method,v.evidence.method);
});
test("MK-N187–190 solves two pinned values with balanced endpoint flux",()=>{
 const v=cli(["--evaluate","M3DMeshHarmonic[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}]"]).record.result.value;
 assert.deepEqual(v.data.potential,[0.5,0,1]);
 assert.equal(v.data.conductance,0.25);
 assert.equal(v.data.method,v.evidence.method);
});
test("MK-N191–194 compares heat distance and edge length on a right triangle",()=>{
 const v=cli(["--evaluate","M3DMeshDistance[{0,0,0,1,0,0,0,1,0},{0,1,2},{0,2,1}]"]).record.result.value;
 assert.ok(Math.abs(v.data.targetEstimate-Math.SQRT1_2)<1e-9);
 assert.equal(v.data.targetEdge,1);
 assert.equal(v.data.method,v.evidence.method);
 assert.deepEqual(v.evidence.qualification,v.data.qualification);
 assert.equal(v.evidence.qualification.operation,"M3DMeshDistance");
 assert.ok(v.data.heatResidual<=v.evidence.qualification.residualLimit);
 assert.ok(v.data.poissonResidual<=v.evidence.qualification.residualLimit);
});
test("MK-N195–198 traces the harmonic midpoint through a vertex",()=>{
 const v=cli(["--evaluate","M3DMeshContour[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,0.5}]"]).record.result.value;
 assert.equal(v.data.components[0].type,"open");
 assert.equal(v.data.length,Math.SQRT1_2);
 assert.equal(v.data.method,v.evidence.method);
});
test("MK-N199–202 integrates the sublevel triangle at one quarter volt",()=>{
 const v=cli(["--evaluate","M3DMeshAreaProfile[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}]"]).record.result.value;
 assert.equal(v.data.samples[1].area,0.0625);
 assert.equal(v.data.samples[4].area,0.5);
 assert.equal(v.data.method,v.evidence.method);
});
test("MK-N203–206 inverts a triangular area distribution into four bands",()=>{
 const v=cli(["--evaluate","M3DMeshBands[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}]"]).record.result.value;
 assert.ok(Math.abs(v.data.bands[0].upper-Math.sqrt(0.125))<1e-10);
 assert.equal(v.data.targetArea,0.125);
 assert.equal(v.data.method,v.evidence.method);
});
for(const [head,parameters] of [["Split","1,2,0.5"],["Extract","1,2,4,2"],["Mirror","1,0,0,0"]]){
 test("Native mesh "+head+" preserves face attribution",()=>{
 const v=cli(["--evaluate","M3DMesh"+head+"[{0,0,0,1,0,0,0,1,0},{0,1,2},{"+parameters+"}]"]).record.result.value;
 assert.equal(v.data.method,v.evidence.method);
 assert.equal(v.data.parts[0].sourceFaces[0],0);
 });
}
