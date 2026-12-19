import {runCatenoidFlow,openCatenoidProject,catenoidParity} from "../../renderer/src/projects/catenoidProject";
import {scientificOperationMaturity,scienceRunEvidence,SCIENTIFIC_INVENTORY_EVIDENCE} from "@math3d/core";
import {openScienceProject,strictScienceReplay,compareScienceSeries} from "@math3d/core";
import {parseProjectPackage} from "../../renderer/src/projects/projectResources";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createScientificApiServer } from "../../services/scientific-api/server";
import { MATH3D_PLATFORM_DISCOVERY, type ScientificOperationDescriptor } from "@math3d/core";
import { runScientificCli } from "./cli";
import { createScientificCliReceipt } from "./receipt";
import { SCIENTIFIC_OPERATION_BINDINGS } from "../../renderer/src/scientificOperationBindings";

const server = createScientificApiServer();
let origin = "";
const tempFolders: string[] = [];
const temporaryFolder = async (prefix: string) => {
  const folder = await mkdtemp(path.join(tmpdir(), prefix));
  tempFolders.push(folder);
  return folder;
};
beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  await Promise.all(tempFolders.map(folder => {
    if (path.dirname(path.resolve(folder)) !== path.resolve(tmpdir()))
      throw new Error("Refusing to remove a folder outside the test temp directory.");
    return rm(folder, { recursive: true, force: true });
  }));
});

const run = async (...args: string[]) => {
  let out = "";
  let error = "";
  const code = await runScientificCli(["verify","replay","compare","review","catenoid","review-curvature"].includes(args[0]) ? args : [...args, "--url", origin], {
    out: text => { out += text; }, error: text => { error += text; },
  });
  return { code, out, error };
};

describe("scientific CLI discovery", () => {
  it("uses the editor flow headlessly and opens the package without its original store",async()=>{
    const dir=await temporaryFolder("catenoid-"),file=path.join(dir,"study.json");
    const request="tools/scientific-cli/fixtures/catenoid.json";
    const result=await run("catenoid","--request",request,"--project",file);
    expect(result.code).toBe(0);
    const raw=await readFile(file,"utf8");
    const review=await run("review-curvature",file);
    expect(JSON.parse(review.out).maturity).toBe("C5");
    const cylinder=JSON.parse(await readFile("tools/scientific-cli/fixtures/curvature-flow.json","utf8")).steps[0];
    const witness=openCatenoidProject(raw).report.parametric;
    expect(witness.cylinder.surface).toEqual(cylinder.input.surface);
    expect(witness.parameters).toEqual(cylinder.parameters);
    await rm(file);
    const saved=openCatenoidProject(raw);
    expect(saved.index).toBe(67);
    expect(catenoidParity(saved.report,runCatenoidFlow(JSON.parse(await readFile(request,"utf8"))))).toBe(true);
  });
  it("reviews each fixture independently and requires every proof from the same run",async()=>{
    const dir=await temporaryFolder("review-");
    for(const [id,fixture] of [["surface.area.spherical-cap","spherical-cap"],["cas.differentiate.polynomial","polynomial-derivative"]]){
      const file=path.join(dir,fixture+".m3d");
      const args=["execute",id,"--request","tools/scientific-cli/fixtures/"+fixture+".json","--project"];
      expect((await run(...args,file)).code).toBe(0);
      const raw=await readFile(file,"utf8");
      const proofs=scienceRunEvidence(raw);
      const descriptor=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",id) as ScientificOperationDescriptor;
      const rating=(items:typeof proofs)=>scientificOperationMaturity(descriptor,[...SCIENTIFIC_INVENTORY_EVIDENCE,...items],raw);
      expect(JSON.parse((await run("review",file)).out)).toMatchObject({scope:"single-run",maturity:"C5"});
      expect(rating(proofs)).toBe("C5");
      for(const remove of proofs)expect(rating(proofs.filter(p=>p!==remove))).toBe("C4");
      expect((await run(...args,file+".other")).code).toBe(0);
      const other=scienceRunEvidence(await readFile(file+".other","utf8"));
      expect(rating([proofs[0],proofs[1],other[2]])).toBe("C4");
    }
  });
  it("opens a headless cap in the desktop Project reader and refuses overwrite",async()=>{
    const file=path.join(await temporaryFolder("science-"),"cap.m3d");
    const args=["execute","surface.area.spherical-cap","--request","tools/scientific-cli/fixtures/spherical-cap.json","--project",file];
    expect(await run(...args)).toMatchObject({code:0});
    const raw=await readFile(file,"utf8");
    expect(parseProjectPackage(raw).project.workspace.artifacts).toHaveLength(1);
    const {receipt}=openScienceProject(raw);
    expect(JSON.parse((await run("replay",file)).out)).toMatchObject({mode:"strict-replay",agrees:true});
    const old={...openScienceProject(raw),providerVersion:"older"};
    expect(()=>strictScienceReplay(old)).toThrow(/version/);
    const area=(old.receipt.result.output as {area:number}).area;
    const left={unit:"m^2" as const,coordinates:[0,1],valid:[true,false],values:[area,null]};
    const right={...left,unit:"cm^2" as const,values:[8*Math.PI*10000,null]};
    const tolerance={absolute:1e-12,relative:0};
    await writeFile(file+".pair",JSON.stringify({left,right,tolerance}));
    expect(JSON.parse((await run("compare",file+".pair")).out)).toMatchObject({mode:"new-numerical-comparison",agrees:true,count:1});
    for(const patch of [{valid:[false,false]},{coordinates:[1,0]},{unit:"m" as const}])
      expect(()=>compareScienceSeries(left,{...right,...patch},tolerance)).toThrow();
    expect(compareScienceSeries(left,{...left,values:[0,null]},tolerance).agrees).toBe(false);
    expect(Math.abs((receipt.result.output as {area:number}).area-8*Math.PI)).toBeLessThanOrEqual(1e-12);
    expect((await run(...args)).code).toBe(1);
    expect(await readFile(file,"utf8")).toBe(raw);
    expect((await run(...args,"--receipt",file+".receipt")).code).toBe(1);
    expect((await run(...args.slice(0,3),file,"--project",file+".bad")).code).toBe(1);
    await expect(readFile(file+".bad")).rejects.toThrow();
  });
  it("lists only verified server operations in text and JSON", async () => {
    const listed = await run("operations");
    expect(listed.code).toBe(0);
    expect(listed.out).toContain("surface.curvature.parametric\t");
    expect(listed.out).not.toContain("curve.analyze\t");
    const json = await run("operations", "--json");
    expect(json.code).toBe(0);
    expect(JSON.parse(json.out)).toHaveLength(77);
  });

  it("shows documentation only for a verified operation", async () => {
    const described = await run("describe", "surface.curvature.parametric");
    expect(described.code).toBe(0);
    expect(described.out).toContain("surface.curvature.parametric");
    const unavailable = await run("describe", "curve.analyze");
    expect(unavailable.code).toBe(1);
    expect(unavailable.error).toMatch(/No verified server operation/);
  });

  it("rejects malformed command options before connecting", async () => {
    const unknown = await run("operations", "--unknown");
    expect(unknown.code).toBe(1);
    expect(unknown.error).toMatch(/Unknown option/);
  });
});

describe("scientific CLI operation execution", () => {
  it("matches the registered spherical-cap implementation and analytic area", async () => {
    const fixture = path.resolve("tools/scientific-cli/fixtures/spherical-cap.json");
    const request = JSON.parse(await readFile(fixture, "utf8"));
    const executed = await run("execute", "surface.area.spherical-cap", "--request", fixture);
    expect(executed.code).toBe(0);
    const envelope = JSON.parse(executed.out);
    const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
      "surface.area.spherical-cap") as ScientificOperationDescriptor;
    expect(envelope).toMatchObject({ operationId: descriptor.id,
      operationVersion: descriptor.version });
    const direct = await SCIENTIFIC_OPERATION_BINDINGS[descriptor.id].execute(
      request.input, request.parameters) as { area: number };
    expect(Math.abs(envelope.output.area - direct.area)).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(envelope.output.area - 8 * Math.PI)).toBeLessThanOrEqual(1e-12);
  });

  it("reports machine-readable cap failures without creating output", async () => {
    const folder = await temporaryFolder("math3d-cli-cap-failure-");
    const request = path.join(folder, "invalid.json");
    const output = path.join(folder, "result.json");
    await writeFile(request, JSON.stringify({ input: { radius: 2, colatitude: 4 },
      parameters: {} }));
    const invalid = await run("execute", "surface.area.spherical-cap", "--request", request,
      "--output", output, "--errors-json");
    expect(invalid.code).toBe(1);
    expect(invalid.out).toBe("");
    expect(JSON.parse(invalid.error)).toMatchObject({ ok: false,
      error: { code: "INVALID_REQUEST" } });
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
    const missing = await runScientificCli(["execute", "surface.area.spherical-cap",
      "--request", request, "--url", "http://127.0.0.1:1", "--errors-json"],
    { out: () => {}, error: text => { expect(JSON.parse(text).error.code)
      .toBe("HOST_UNAVAILABLE"); } });
    expect(missing).toBe(1);
  });

  it("executes a verified operation from a JSON request and emits its versioned result", async () => {
    const folder = await temporaryFolder("math3d-cli-execute-");
    const request = path.join(folder, "request.json");
    await writeFile(request, JSON.stringify({ input: { mesh: {
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2],
    } }, parameters: {} }));
    const executed = await run("execute", "mesh.normals.compute", "--request", request);
    expect(executed.code).toBe(0);
    expect(JSON.parse(executed.out)).toMatchObject({ operationId: "mesh.normals.compute",
      output: { normals: [0, 0, 1, 0, 0, 1, 0, 0, 1] } });
    const destination = path.join(folder, "result.json");
    const saved = await run("execute", "mesh.normals.compute", "--request", request,
      "--output", destination);
    expect(saved.code).toBe(0);
    expect(saved.out).toBe("");
    expect(JSON.parse(await readFile(destination, "utf8")).operationId).toBe("mesh.normals.compute");
    const refused = await run("execute", "mesh.normals.compute", "--request", request,
      "--output", destination);
    expect(refused.code).toBe(1);
    expect(refused.error).toMatch(/EEXIST/);
  });

  it("refuses invalid and unavailable operations without writing a result", async () => {
    const folder = await temporaryFolder("math3d-cli-invalid-");
    const request = path.join(folder, "request.json");
    const output = path.join(folder, "result.json");
    await writeFile(request, JSON.stringify({ input: { mesh: { positions: "bad" } } }));
    const invalid = await run("execute", "mesh.normals.compute", "--request", request,
      "--output", output);
    expect(invalid.code).toBe(1);
    expect(invalid.error).toMatch(/Invalid input or parameters/);
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
    const unavailable = await run("execute", "curve.analyze", "--request", request);
    expect(unavailable.code).toBe(1);
    expect(unavailable.error).toMatch(/No verified server operation/);
  });

  it("bounds request bytes and rejects malformed JSON before execution", async () => {
    const folder = await temporaryFolder("math3d-cli-bounds-");
    const request = path.join(folder, "request.json");
    await writeFile(request, "{invalid");
    const malformed = await run("execute", "mesh.normals.compute", "--request", request);
    expect(malformed.code).toBe(1);
    expect(malformed.error).toMatch(/JSON|property name/i);
    await writeFile(request, " ".repeat(8 * 1024 * 1024 + 1));
    const oversized = await run("execute", "mesh.normals.compute", "--request", request,
      "--errors-json");
    expect(oversized.code).toBe(1);
    expect(JSON.parse(oversized.error)).toMatchObject({ ok: false,
      error: { code: "REQUEST_TOO_LARGE" } });
  });
});

describe("scientific CLI workflows", () => {
  const steps = [
    { id: "roots", operationId: "graph2d.roots.quadratic",
      input: { a: { $from: "distance", path: "distance" }, b: 0, c: -1 }, parameters: {} },
    { id: "distance", operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} },
    { id: "other", operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [0, 1, 0] }, parameters: {} },
  ];

  it("preflights and executes a selected dependency graph through verified bindings", async () => {
    const folder = await temporaryFolder("math3d-cli-workflow-");
    const request = path.join(folder, "workflow.json");
    await writeFile(request, JSON.stringify({ steps }));
    const selected = ["workflow", "--request", request, "--mode", "selected",
      "--selected", "roots"];
    const preflight = await run(...selected, "--preflight");
    expect(preflight.code).toBe(0);
    expect(JSON.parse(preflight.out)).toMatchObject({ kind: "workflow-preflight",
      result: { selectedIds: ["distance", "roots"] } });
    const executed = await run(...selected);
    expect(executed.code).toBe(0);
    const result = JSON.parse(executed.out);
    expect(result.kind).toBe("workflow-run");
    expect(result.result.steps.map((step: { id: string }) => step.id))
      .toEqual(["distance", "roots"]);
    expect(result.result.steps[1].output.roots).toBeDefined();
  });

  it("rejects invalid graph options and unverified nodes", async () => {
    const folder = await temporaryFolder("math3d-cli-workflow-invalid-");
    const request = path.join(folder, "workflow.json");
    await writeFile(request, JSON.stringify({ steps: [{ id: "bad", operationId: "curve.analyze",
      input: {} }] }));
    const unverified = await run("workflow", "--request", request);
    expect(unverified.code).toBe(1);
    expect(unverified.error).toMatch(/unverified server operation/);
    const missingSelection = await run("workflow", "--request", request, "--mode", "selected");
    expect(missingSelection.code).toBe(1);
    expect(missingSelection.error).toMatch(/Invalid command/);
    const invalidMode = await run("workflow", "--request", request, "--mode", "random");
    expect(invalidMode.code).toBe(1);
    expect(invalidMode.error).toMatch(/Invalid workflow mode/);
  });

  it("rejects a cycle before any operation runs", async () => {
    const folder = await temporaryFolder("math3d-cli-workflow-cycle-");
    const request = path.join(folder, "workflow.json");
    await writeFile(request, JSON.stringify({ steps: [
      { id: "a", operationId: "geometry.distance.euclidean",
        input: { first: { $from: "b", path: "first" }, second: [0, 0, 0] }, parameters: {} },
      { id: "b", operationId: "geometry.distance.euclidean",
        input: { first: { $from: "a", path: "first" }, second: [1, 0, 0] }, parameters: {} },
    ] }));
    const result = await run("workflow", "--request", request, "--preflight");
    expect(result.code).toBe(1);
    expect(result.error).toMatch(/cycl/i);
    expect(result.out).toBe("");
  });

  it("runs the parametric curvature Flow with matching analytic evidence", async () => {
    const fixture = path.resolve("tools/scientific-cli/fixtures/curvature-flow.json");
    const folder = await temporaryFolder("math3d-cli-curvature-");
    const receipt = path.join(folder, "curvature-receipt.json");
    const preflight = await run("workflow", "--request", fixture, "--preflight");
    expect(preflight.code).toBe(0);
    expect(JSON.parse(preflight.out).result.selectedIds).toEqual(["numerical", "analytic"]);
    const executed = await run("workflow", "--request", fixture, "--receipt", receipt);
    expect(executed.code).toBe(0);
    const saved = JSON.parse(await readFile(receipt, "utf8"));
    const steps = saved.result.result.steps;
    expect(steps.map((step: { operationId: string }) => step.operationId)).toEqual([
      "surface.curvature.parametric", "surface.curvature.analytic-reference",
    ]);
    for (const step of steps) {
      const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
        step.operationId) as ScientificOperationDescriptor;
      expect(step.operationVersion).toBe(descriptor.version);
      expect(step.implementationId).toBe(descriptor.implementationId);
    }
    const candidate = steps[0].output.field;
    const reference = steps[1].output;
    expect(candidate.sampleCount).toBe(63);
    expect(steps[0].output.validation).toMatchObject({ referenceStatus: "passed",
      referenceComparedCount: 63, finiteValues: true, domainCoverage: 1 });
    for (const [name, valuesPerSample] of [["gaussianCurvature", 1],
      ["meanCurvature", 1], ["principalCurvatures", 2]] as const) {
      for (let index = 0; index < candidate.sampleCount * valuesPerSample; index += 1) {
        const expected = reference[name][index];
        const actual = candidate[name][index];
        expect(Number.isFinite(actual)).toBe(true);
        expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
          0.001 + 0.01 * Math.abs(expected));
      }
    }
    const verified = await run("verify", receipt);
    expect(verified.code).toBe(0);
    expect(JSON.parse(verified.out)).toMatchObject({ valid: true, kind: "workflow" });
  });

  it("reports missing host and interrupted Flow transport as machine-readable failures", async () => {
    const fixture = path.resolve("tools/scientific-cli/fixtures/curvature-flow.json");
    const messages: string[] = [];
    const io = { out: () => {}, error: (message: string) => { messages.push(message); } };
    const missing = await runScientificCli(["workflow", "--request", fixture,
      "--preflight", "--url", "http://127.0.0.1:1", "--errors-json"], io);
    expect(missing).toBe(1);
    expect(JSON.parse(messages.pop()!).error.code).toBe("HOST_UNAVAILABLE");
    const controller = new AbortController();
    controller.abort();
    const interrupted = await runScientificCli(["workflow", "--request", fixture,
      "--url", origin, "--errors-json"], io, controller.signal);
    expect(interrupted).toBe(130);
    expect(JSON.parse(messages.pop()!).error.code).toBe("INTERRUPTED");
  });
});

describe("scientific CLI run receipts", () => {
  it("records and verifies an operation without contacting the server again", async () => {
    const folder = await temporaryFolder("math3d-cli-receipt-");
    const request = path.join(folder, "request.json");
    const receipt = path.join(folder, "receipt.json");
    await writeFile(request, JSON.stringify({ input: { value: 3, modulus: 11 }, parameters: {} }));
    const recorded = await run("execute", "number-theory.modular-inverse.compute",
      "--request", request, "--receipt", receipt);
    expect(recorded.code).toBe(0);
    expect(recorded.out).toBe("");
    const saved = JSON.parse(await readFile(receipt, "utf8"));
    expect(saved.result.output.inverse).toBe(4);
    expect(saved.integrity.digest).toMatch(/^[a-f0-9]{64}$/);
    let out = "";
    const code = await runScientificCli(["verify", receipt], {
      out: text => { out += text; }, error: () => { throw new Error("Unexpected verification error"); },
    });
    expect(code).toBe(0);
    expect(JSON.parse(out)).toMatchObject({ valid: true, kind: "operation",
      operationIds: ["number-theory.modular-inverse.compute"] });
    saved.result.output.inverse = 5;
    await writeFile(receipt, JSON.stringify(saved));
    const changed = await run("verify", receipt);
    expect(changed.code).toBe(1);
    expect(changed.error).toMatch(/integrity mismatch/);
  });

  it("retains and checks a selected workflow run, refusing a forged contract", async () => {
    const folder = await temporaryFolder("math3d-cli-workflow-receipt-");
    const request = path.join(folder, "workflow.json");
    const receipt = path.join(folder, "receipt.json");
    await writeFile(request, JSON.stringify({ steps: [{ id: "distance",
      operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} }] }));
    const recorded = await run("workflow", "--request", request, "--receipt", receipt);
    expect(recorded.code).toBe(0);
    expect(JSON.parse((await run("verify", receipt)).out)).toMatchObject({
      valid: true, kind: "workflow", operationIds: ["geometry.distance.euclidean"] });
    const body = JSON.parse(await readFile(receipt, "utf8"));
    body.contracts[0].version = "999.0.0";
    const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
      body.contracts[0].operationId) as ScientificOperationDescriptor;
    const forged = createScientificCliReceipt({ kind: "workflow",
      serverOrigin: body.serverOrigin, request: body.request, result: body.result,
      descriptors: [{ ...descriptor, version: "999.0.0" }] });
    await writeFile(receipt, JSON.stringify(forged));
    const changed = await run("verify", receipt);
    expect(changed.code).toBe(1);
    expect(changed.error).toMatch(/contract is unavailable or changed/);

    const forgedStep = createScientificCliReceipt({ kind: "workflow",
      serverOrigin: body.serverOrigin, request: body.request,
      result: { ...body.result, result: { ...body.result.result,
        steps: body.result.result.steps.map((step: Record<string, unknown>) => ({
          ...step, resolvedInput: { first: "invalid", second: [3, 4, 0] },
        })) } },
      descriptors: [descriptor] });
    await writeFile(receipt, JSON.stringify(forgedStep));
    const invalidInput = await run("verify", receipt);
    expect(invalidInput.code).toBe(1);
    expect(invalidInput.error).toMatch(/violates its contracts/);
  });
});

describe("built scientific CLI", () => {
  const runProcess = async (args: string[], stdin?: string) => {
    const child = spawn(process.execPath, [path.resolve("output/scientific-cli/math3d-science.mjs"),
      ...args, "--url", origin], { stdio: "pipe" });
    let out = "";
    let error = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { out += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { error += chunk; });
    child.stdin.end(stdin);
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    return { code, out, error };
  };

  it("reads stdin and executes through the bundled command against the real API", async () => {
    const request = JSON.stringify({ input: { value: 3, modulus: 11 }, parameters: {} });
    const result = await runProcess(["execute", "number-theory.modular-inverse.compute",
      "--request", "-"], request);
    expect(result.code).toBe(0);
    expect(result.error).toBe("");
    expect(JSON.parse(result.out)).toMatchObject({ operationId:
      "number-theory.modular-inverse.compute", output: { inverse: 4 } });
  });

  it("returns a nonzero exit status for invalid bundled input", async () => {
    const result = await runProcess(["execute", "number-theory.modular-inverse.compute",
      "--request", "-"], JSON.stringify({ input: { value: "bad", modulus: 11 } }));
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.error).toMatch(/Invalid input or parameters/);
  });
});
