import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { createScientificApiServer } from "../../services/scientific-api/server";
import { runScientificCli } from "./cli";

const server = createScientificApiServer();
let origin = "";
beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });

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
