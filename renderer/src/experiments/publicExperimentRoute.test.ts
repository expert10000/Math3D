import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { routeExperiments } from "../../../apps/web/cloudflare/experiment-gallery.mjs";
import { newExperiment, readExperiment } from "@math3d/core";

const issuer = "https://gallery-test.cloudflareaccess.com";
const audience = "test-experiment-publish";
const host = "https://app.math3dlab.com";
const root = "/api/experiments";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "gallery-test", alg: "RS256" };
const migration = readFileSync(new URL("../../../apps/web/cloudflare/experiment-gallery.sql", import.meta.url), "utf-8");
const encode = (input: unknown) => Buffer.from(JSON.stringify(input)).toString("base64url");
function assertion(sub: string, aud = audience) {
  const data = `${encode({ kid: jwk.kid, alg: "RS256" })}.${encode({ sub, aud, iss: issuer, exp: Math.floor(Date.now() / 1000) + 60 })}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`;
}

function fixture() {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ keys: [jwk] })));
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(migration);
  const prepare = (sql: string) => {
    const statement = sqlite.prepare(sql);
    const bound = (values: (string | number)[]) => ({
      first: () => statement.get(...values),
      all: () => ({ results: statement.all(...values) }),
      run: () => ({ meta: statement.run(...values) }),
    });
    return { ...bound([]), bind: (...values: (string | number)[]) => bound(values) };
  };
  const env = { MATH3D_CF_ACCESS_ISSUER: issuer, MATH3D_EXPERIMENT_PUBLISH_AUD: audience, MATH3D_EXPERIMENTS_DB: {
    prepare, batch(statements: ReturnType<typeof prepare>[]) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map(statement => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  } };
  const request = (path: string, init?: RequestInit) => routeExperiments({ request: new Request(`${host}${root}${path}`, init), env });
  const post = (body: unknown, sub?: string, origin = host) => request("/publish", {
    method: "POST", headers: { origin, "content-type": "application/json", ...(sub ? { "cf-access-jwt-assertion": assertion(sub) } : {}) },
    body: JSON.stringify(body),
  });
  return { request, post };
}
afterEach(() => vi.unstubAllGlobals());

describe("public experiment Gallery", () => {
  it("publishes an immutable public definition, supports anonymous browsing, and permits owner-only removal", async () => {
    const { request, post } = fixture();
    const experiment = { ...newExperiment(), title: "Test worksheet", theory: "A worked ellipse",
      scene: { projectId: "private-project", documentId: "private-scene", label: "Private workspace" } };
    const published = await post(experiment, "publisher");
    expect(published.status).toBe(201);
    expect(published.headers.get("access-control-allow-origin")).toBeNull();
    const { id } = await published.json();
    expect((await (await post(experiment, "publisher")).json()).id).toBe(id);
    const page = await request("?q=ellipse");
    expect(page.headers.get("access-control-allow-origin")).toBe("*");
    expect(await page.json()).toMatchObject({ entries: [{ id, title: experiment.title }], cursor: null });
    const opened = await (await request(`/${id}`)).json();
    expect(opened.experiment).toEqual({ ...readExperiment(experiment), scene: null });
    expect(JSON.stringify(opened)).not.toContain("private-project");
    expect(opened.owner).toBeUndefined();
    const remove = (sub: string) => request(`/publish?id=${id}`, { method: "DELETE", headers: {
      origin: host, "cf-access-jwt-assertion": assertion(sub),
    } });
    expect((await remove("other-user")).status).toBe(404);
    expect((await request(`/${id}`)).status).toBe(200);
    expect((await remove("publisher")).status).toBe(200);
    expect((await request(`/${id}`)).status).toBe(404);
  });

  it("validates the worksheet, origin, content size, and publishing audience", async () => {
    const { request, post } = fixture();
    expect((await post(newExperiment())).status).toBe(401);
    expect((await post(newExperiment(), "publisher", "https://another.example")).status).toBe(403);
    expect((await request("/publish", { headers: { "cf-access-jwt-assertion": assertion("publisher", "worker-audience") } })).status).toBe(401);
    expect((await post({ ...newExperiment(), plot: { min: 0, max: 1, rows: 4, curves: [{ label: "bad", expression: "unbound", when: "" }] } }, "publisher")).status).toBe(400);
    expect((await post({ payload: "x".repeat(513 * 1024) }, "publisher")).status).toBe(413);
    expect((await request("?cursor=malformed")).status).toBe(400);
  });

  it("paginates without duplicates and enforces the owner's daily limit", async () => {
    const { request, post } = fixture();
    for (let index = 0; index < 25; index++)
      expect((await post({ ...newExperiment(), title: `Worksheet ${index}` }, `owner-${index % 3}`)).status).toBe(201);
    const first = await (await request("")).json();
    const second = await (await request(`?cursor=${first.cursor}`)).json();
    expect(first.entries).toHaveLength(24);
    expect(second.entries).toHaveLength(1);
    expect(new Set([...first.entries, ...second.entries].map(entry => entry.id)).size).toBe(25);
    for (let index = 0; index < 3; index++)
      expect((await post({ ...newExperiment(), title: `Extra ${index}` }, "owner-0")).status).toBe(201);
    expect((await post({ ...newExperiment(), title: "Over quota" }, "owner-0")).status).toBe(429);
  });
});
