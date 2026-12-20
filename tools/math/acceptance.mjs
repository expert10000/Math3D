import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";

export const desktop=[
  "Bilingual Geometry retains one box across both undo and redo steps",
  "symbolic notebook reopens the verified project after cold restart",
  "Kernel Lab verifies, plots, reopens and transfers a mathematical snapshot",
  "theorem links and saved journeys retain checked results across restart",
  "Atlas evidence survives a cold restart and project import",
];
export function checkTests(report,required){
  assert.equal(report.errors.length,0);
  assert.equal(report.stats.unexpected,0);
  assert.equal(report.stats.flaky,0);
  const specs=[];
  function walk(suites){
    for(const suite of suites){
      specs.push(...suite.specs);
      walk(suite.suites??[]);
    }
  }
  walk(report.suites);
  for(const name of required){
    const hits=specs.filter(s=>s.title===name);
    assert.equal(hits.length,1,name);
    const tests=hits[0].tests;
    assert.ok(tests.length&&tests.every(t=>t.status==="expected"&&t.expectedStatus==="passed"&&
      t.results.length===1&&t.results[0].status==="passed"),name);
  }
  return required;
}
export function checkBench(report){
  assert.equal(report.schema,"math3d.benchmark/1");
  assert.ok(Number.isInteger(report.count)&&report.count>=5);
  const ids=["arithmetic","algebra","derivative","primitive","integral","roots","matrix","Euler","sphere","torus","catenoid","unsupported","cancellation"];
  assert.deepEqual(report.rows.map(r=>r.id),ids);
  for(const row of report.rows){
    assert.equal(row.status,"pass",row.id);
    assert.equal(row.provider,"native");
    assert.equal(row.n,report.count);
    assert.equal(row.warmMs.length,row.n);
    assert.ok([row.firstMs,row.medianMs,row.p95Ms,...row.warmMs].every(n=>Number.isFinite(n)&&n>=0));
    if(row.tolerance===undefined)assert.deepEqual(row.actual,row.expected);
    else assert.ok(Number.isFinite(row.actual)&&Number.isFinite(row.expected)&&Math.abs(row.actual-row.expected)<=row.tolerance);
  }
  return report.corpusHash;
}
export function qualify(dir,sha){
  assert.match(sha,/^[a-f0-9]{40}$/);
  const hashes={};
  function read(job,file){
    const key=job+"-"+sha+"/"+file;
    const raw=readFileSync(join(dir,key));
    hashes[key]=createHash("sha256").update(raw).digest("hex");
    return JSON.parse(raw.toString("utf8"));
  }
  const source=file=>read("mk-e-source",file);
  const identity=read("mk-installed","mk-installed-identity.json");
  assert.equal(identity.commit,sha);
  assert.equal(identity.channel,"unsigned-dev");
  for(const key of ["executable","installer"])assert.match(identity[key],/^[a-f0-9]{64}$/i);
  assert.notEqual(identity.executable,identity.installer);
  const bench=checkBench(source("mk-benchmark.json"));
  const unit=source("mk-e-results.json");
  assert.ok(unit.success&&unit.numFailedTests===0&&unit.numPassedTests>0);
  const first=source("mk-python.json"),second=source("mk-python-replay.json");
  assert.deepEqual(first.manifest,second.manifest);
  assert.equal(first.manifest.backend,"python");
  for(const id of ["d","roots"]){
    const a=first.records.find(r=>r.id===id).run,b=second.records.find(r=>r.id===id).run;
    assert.notEqual(a.primary.jobId,b.primary.jobId);
    for(const run of [a,b]){
      assert.equal(run.primary.backendId,"python");
      assert.equal(run.comparison.backendId,"native");
      assert.equal(run.verified,true);
    }
  }
  const sourceTests=checkTests(source("mk-e-desktop.json"),[...desktop,
    "Native policy survives cold restart without trusting a cached engine","live python agrees with Native through desktop IPC"]);
  const web=checkTests(read("mk-web","mk-web.json"),[
    "Architecture compares an exact example and opens the same operation in Kernel Lab",
    "Exact commands share the inspector and editable notebook",
    "Plan preview locates held effects and never publishes a result",
    "Exact arithmetic and guarded simplification remain inspectable",
    "Notebook preserves the selected Factor operation",
    "Session definitions survive edits and reject a partial reassignment",
    "Scene migration highlights every loss and preserves independent edits through twenty focus changes",
    "Scene migration exports only an equivalent preview and stages removals without applying them",
    "Journey migration keeps output labels and checks evidence without running the original builder",
    "Migration checks expose native bounds and Journey values pending external comparison",
    "A held local module and stepped plot stay independent of the command session",
    "A bound drag cancels or commits once and cold restore retains the pinned controller",
    "Recorded updates and measurements resolve stable IDs after a layout change",
    "Touch slider uses the same local update as keyboard input",
    "Two private panels retain independent values and keyboard actions at narrow width",
    "A second writer and a script override cannot change a bound box until detach",
    "Bilingual Geometry retains one box across both undo and redo steps",
    "Restoring both unfinished drafts merges a box by ID without running either source",
    "Scene Script only preserves anonymous IDs and capture without the command UI",
    "Scene Script and translated commands agree on object state and rendered area",
    "Typed removal reports the original IDs and undo restores them together",
    "Session Plot keeps gaps and opens an editable derivative in Graph",
    "Geometry commands preview, discard and update a box by stable ID",
    "Shared command bar and notebook retain immutable results across edits",
    "Grouped command undo redo and cold reopen preserve width nine",
    "Geometry inspector copies and previews an edit without committing on copy",
    "Keyboard apply rejects an older Lab preview after a command bar edit",
    "Graphics3D previews a variable sphere and opens an editable Geometry object",
    "Graphics3D transfers a composed snapshot into Mesh",
    "Graph commands inspect layers, vary a control and stage an explicit curve",
    "Surface commands retain analytic probes and explicitly open a new Surface",
    "Native commands and teleportation connect circuit stages, branches and fidelity",
    "Bell explorer links axes, white noise, native command results and fitted pairs",
    "Pair tomography recovers joint correlations and separates sampling uncertainty from fitted negativity",
    "Tomography reconstructs counts, reports projection and keeps edited measurements",
    "Process inspection links Choi rank, Bloch probes and channel order",
    "Channel controls update measurement and decision probabilities and save the study",
    "Engine diagnostics record validated comparisons and replay the actual engine",
    "WebGL-free startup and direct links retain working Density and Architecture views",
    "Quantum checks replay raw values, isolate a discrepancy and open both example inputs",
    "Density distinguishes entanglement, mixing and unequal subsystems and accepts Spectral snapshots",
    "linked spectral studies follow a three-state transfer and clear stale results",
    "Pauli X links the probability and Bloch plots and restores the selected sample",
    "Journey builder opens pins without execution and replays a linked child",
    "Architecture Explorer shares the full calculator and notebook with main navigation",
    "web Native API and saved torus replay",
    "notebook updates a dependent proof and replays its project",
    "primary navigation opens the independent Lab and retains an edited notebook",
    "field worker refines, replays a portable mesh and clears results on edits",
    "offline comparison recomputes the receipt instead of trusting its verdict",
    "Native explorers invalidate edited results and retain the original session records",
    "rotation preserves the world probe and a plane above the vertex clears it",
  ]);
  const installed=checkTests(read("mk-installed","mk-installed.json"),desktop);
  return {schema:"math3d.kernel.acceptance/1",sha,status:"passed",bench,unitTests:unit.numPassedTests,
    sourceTests,web,installed,identity,hashes,excluded:["live Sage","live Wolfram","upgrade","signing","release distribution"]};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [, ,dir,sha]=process.argv;
  let result;
  try{
    result=qualify(dir,sha);
    if(process.env.GITHUB_ACTIONS==="true")for(const key of ["SOURCE","WEB","INSTALLED"])assert.equal(process.env[key],"success",key);
  }
  catch(error){result={schema:"math3d.kernel.acceptance/1",sha,status:"blocked",reason:String(error)};process.exitCode=1;}
  writeFileSync("mk-acceptance.json",JSON.stringify(result,null,2));
  console.log(result);
}
