import { accessAllowed } from "./compute-route.mjs";
import { MAX_EXPERIMENT_FILE_BYTES, readExperiment } from "../../../packages/core/src/mathExperiment.ts";

const ROOT = "/api/experiments";
const PAGE_SIZE = 24;
const DAILY_LIMIT = 12;
const DAY = 86400000;
const idPattern = "[a-f0-9]{32}";
const validId = new RegExp(`^${idPattern}$`);
const cursorPattern = new RegExp(`^(\\d{13})-(${idPattern})$`);

function json(value, status = 200, readable = true) {
  return Response.json(value, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(readable ? { "access-control-allow-origin": "*" } : {}),
    },
  });
}

const error = (status, message, readable) => json({ error: message }, status, readable);
const digest = async (value) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
  byte => byte.toString(16).padStart(2, "0")).join("");
const summary = row => ({ id: row.id, title: row.title, description: row.description, publishedAt: row.published_at });

async function readDefinition(request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") || !request.body)
    throw new TypeError("Send a Math3D experiment as JSON.");
  if (Number(request.headers.get("content-length")) > MAX_EXPERIMENT_FILE_BYTES) throw new RangeError("Publication exceeds 512 KB.");
  const reader = request.body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_EXPERIMENT_FILE_BYTES) { await reader.cancel(); throw new RangeError("Publication exceeds 512 KB."); }
      text += decoder.decode(value, { stream: true });
    }
    return { ...readExperiment(JSON.parse(text + decoder.decode())), scene: null };
  } finally { reader.releaseLock(); }
}

async function browse(db, url, owner) {
  const rawCursor = url.searchParams.get("cursor");
  const cursor = rawCursor && cursorPattern.exec(rawCursor);
  if (rawCursor && !cursor) return error(400, "Invalid Gallery page.", !owner);
  const query = (url.searchParams.get("q") || "").trim().toLowerCase();
  if (query.length > 100) return error(400, "Search is limited to 100 characters.", !owner);
  const ownerClause = owner ? "owner = ? AND" : "";
  const where = `${ownerClause} (? = '' OR instr(search_text, ?) > 0) AND (published_at, id) < (?, ?)`;
  const result = await db.prepare(`SELECT id, title, description, published_at FROM experiment_publication
    WHERE ${where} ORDER BY published_at DESC, id DESC LIMIT ?`)
    .bind(...(owner ? [owner] : []), query, query, cursor ? Number(cursor[1]) : 9999999999999, cursor?.[2] ?? "z", PAGE_SIZE + 1).all();
  const page = result.results.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return json({ entries: page.map(summary), cursor: result.results.length > PAGE_SIZE && last ? `${last.published_at}-${last.id}` : null }, 200, !owner);
}

async function publish(request, db, owner) {
  let experiment;
  try { experiment = await readDefinition(request); }
  catch (cause) { return error(cause instanceof RangeError && cause.message === "Publication exceeds 512 KB." ? 413 : 400,
    cause instanceof SyntaxError ? "Invalid worksheet JSON." : cause.message, false); }
  const definition = JSON.stringify(experiment);
  const fingerprint = await digest(definition);
  const select = db.prepare("SELECT id, title, description, published_at FROM experiment_publication WHERE owner = ? AND fingerprint = ?").bind(owner, fingerprint);
  const known = await select.first();
  if (known) return json(summary(known), 200, false);
  const id = crypto.randomUUID().replaceAll("-", "");
  const now = Date.now(), day = Math.floor(now / DAY);
  const description = experiment.theory.replace(/\s+/g, " ").slice(0, 320);
  const search = `${experiment.title}\n${experiment.theory}`.toLowerCase();
  const [, quota, inserted] = await db.batch([
    db.prepare("DELETE FROM experiment_publication_quota WHERE day < ?").bind(day - 1),
    db.prepare(`INSERT INTO experiment_publication_quota (owner, day, operation_id)
      SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM experiment_publication_quota WHERE owner = ? AND day = ?) < ?
      AND NOT EXISTS (SELECT 1 FROM experiment_publication WHERE owner = ? AND fingerprint = ?)`)
      .bind(owner, day, id, owner, day, DAILY_LIMIT, owner, fingerprint),
    db.prepare(`INSERT INTO experiment_publication (id, owner, fingerprint, published_at, title, description, search_text, definition)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM experiment_publication_quota WHERE operation_id = ?)`)
      .bind(id, owner, fingerprint, now, experiment.title, description, search, definition, id),
  ]);
  if (!quota.meta.changes || !inserted.meta.changes) {
    const duplicate = await select.first();
    return duplicate ? json(summary(duplicate), 200, false) : error(429, "Daily publication limit reached. Try again tomorrow.", false);
  }
  return json({ id, title: experiment.title, description, publishedAt: now }, 201, false);
}

export async function routeExperiments({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "");
  const publishing = path === `${ROOT}/publish`;
  const id = path.startsWith(`${ROOT}/`) ? path.slice(ROOT.length + 1) : "";
  if (!publishing && path !== ROOT && !validId.test(id)) return error(404, "Worksheet not found.");
  const db = env.MATH3D_EXPERIMENTS_DB;
  if (!db || (publishing && !env.MATH3D_EXPERIMENT_PUBLISH_AUD))
    return error(503, "The public experiment Gallery is unavailable on this host.", !publishing);
  try {
    if (!publishing) {
      if (request.method !== "GET") return error(405, "This Gallery route accepts GET.");
      if (!id) return await browse(db, url, null);
      const result = await db.prepare(`SELECT id, title, description, published_at, definition
        FROM experiment_publication WHERE id = ?`).bind(id).first();
      return result ? json({ ...summary(result), experiment: JSON.parse(result.definition) }) : error(404, "Worksheet not found.");
    }
    if (!["GET", "POST", "DELETE"].includes(request.method)) return error(405, "Unsupported publishing action.", false);
    if (request.method !== "GET" && request.headers.get("origin") !== url.origin)
      return error(403, "Publish from the hosted Math3D app.", false);
    const subject = await accessAllowed(request, env, env.MATH3D_EXPERIMENT_PUBLISH_AUD);
    if (!subject) return error(401, "Sign in to publish worksheets.", false);
    if (request.method === "GET" && url.searchParams.get("signin") === "1") {
      return new Response(null, { status: 303, headers: { location: "/?experiments=public", "cache-control": "no-store" } });
    }
    const owner = await digest(`${env.MATH3D_CF_ACCESS_ISSUER.replace(/\/$/, "")}\n${subject}`);
    if (request.method === "GET") return await browse(db, url, owner);
    if (request.method === "POST") return await publish(request, db, owner);
    const target = url.searchParams.get("id") || "";
    if (!validId.test(target)) return error(400, "Invalid worksheet identifier.", false);
    const removed = await db.prepare("DELETE FROM experiment_publication WHERE id = ? AND owner = ?").bind(target, owner).run();
    return removed.meta.changes === 1 ? json({ removed: true }, 200, false) : error(404, "You do not own this publication.", false);
  } catch {
    return error(503, "The experiment Gallery could not complete the request. Try again shortly.", !publishing);
  }
}
