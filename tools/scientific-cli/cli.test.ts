import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createScientificApiServer } from "../../services/scientific-api/server";
import { runScientificCli } from "./cli";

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
  const code = await runScientificCli([...args, "--url", origin], {
    out: text => { out += text; }, error: text => { error += text; },
  });
  return { code, out, error };
};

describe("scientific CLI discovery", () => {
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
    const oversized = await run("execute", "mesh.normals.compute", "--request", request);
    expect(oversized.code).toBe(1);
    expect(oversized.error).toMatch(/8 MiB/);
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
});
