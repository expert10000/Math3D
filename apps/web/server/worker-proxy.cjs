"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createSagePrivateSessions } = require("./sage-private-sessions.cjs");

const HOST = process.env.MATH3D_WEB_WORKER_PROXY_HOST || "127.0.0.1";
const PORT = Number(process.env.MATH3D_WEB_WORKER_PROXY_PORT || 8787);
const BODY_LIMIT_MB = Math.max(1, Number(process.env.MATH3D_WEB_WORKER_PROXY_BODY_LIMIT_MB || 256));
const BODY_LIMIT_BYTES = BODY_LIMIT_MB * 1024 * 1024;
const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");
const SERVER_VERSION = String(require(path.join(ROOT_DIR, "package.json")).version || "unknown");
const WORKER_CAPABILITIES = Object.freeze([
  "jobs.async",
  "jobs.cancel",
  "cgal.health",
  "cgal.mesh",
  "cgal.validate",
  "cgal.repair",
  "cgal.geodesic-heat",
  "vtk.preview-implicit",
  "vtk.clean-normals",
  "vtk.decimate",
  "vtk.smooth",
  "vtk.boolean",
  "volume.slice",
  "volume.isosurface",
  "volume.distance",
  "volume.streamlines",
]);
const MOBILE_PAIR_TOKEN = String(process.env.MATH3D_MOBILE_PAIR_TOKEN || "").trim();
const MOBILE_PAIR_EXPIRES_AT = Number(process.env.MATH3D_MOBILE_PAIR_EXPIRES_AT || 0);
const SAGE_PRIVATE_URL = String(process.env.MATH3D_SAGE_GATEWAY_URL || "http://127.0.0.1:8770").replace(/\/+$/, "");
const SAGE_PRIVATE_TOKEN = String(process.env.MATH3D_SAGE_GATEWAY_TOKEN || "");
const SAGE_HOSTED_MODE = process.env.MATH3D_SAGE_WEB_AUTH_MODE === "hosted";
const WEB_EDGE_TOKEN = String(process.env.MATH3D_WEB_EDGE_TOKEN || "");
const hostedWorkerUsage = new Map();
if (SAGE_HOSTED_MODE && !["127.0.0.1", "localhost", "::1"].includes(HOST))
  throw new Error("Hosted Sage web proxy must bind to loopback behind an HTTPS reverse proxy.");
if (SAGE_HOSTED_MODE && WEB_EDGE_TOKEN.length < 32)
  throw new Error("MATH3D_WEB_EDGE_TOKEN must contain at least 32 characters in hosted mode.");
if (SAGE_HOSTED_MODE && !process.env.MATH3D_SAGE_WEB_STATE_FILE)
  throw new Error("MATH3D_SAGE_WEB_STATE_FILE is required for restart-safe hosted Sage quotas and revocations.");
const sagePrivateSessions = SAGE_HOSTED_MODE ? createSagePrivateSessions({
  usersJson: process.env.MATH3D_SAGE_WEB_USERS_JSON,
  secret: process.env.MATH3D_SAGE_WEB_SESSION_SECRET,
  origin: process.env.MATH3D_SAGE_WEB_ORIGIN,
  stateFile: process.env.MATH3D_SAGE_WEB_STATE_FILE,
}) : null;
const SAGE_PRIVATE_URL_SAFE = (() => {
  try {
    const url = new URL(SAGE_PRIVATE_URL);
    return !url.username && !url.password && (url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)));
  } catch { return false; }
})();

function secureTokenMatches(received, expected) {
  const receivedBytes = Buffer.from(String(received || ""), "utf8");
  const expectedBytes = Buffer.from(String(expected || ""), "utf8");
  return receivedBytes.length === expectedBytes.length && crypto.timingSafeEqual(receivedBytes, expectedBytes);
}

function authorizeMobilePairingRequest(req, res) {
  if (!MOBILE_PAIR_TOKEN) return true;
  if (!Number.isFinite(MOBILE_PAIR_EXPIRES_AT) || Date.now() >= MOBILE_PAIR_EXPIRES_AT) {
    json(res, 401, { ok: false, error: "Math3D mobile pairing token expired." });
    return false;
  }
  const authorization = String(req.headers.authorization || "");
  const received = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!secureTokenMatches(received, MOBILE_PAIR_TOKEN)) {
    json(res, 401, { ok: false, error: "A valid Math3D mobile pairing token is required." });
    return false;
  }
  return true;
}

function authorizeWebEdgeRequest(req, res) {
  if (!WEB_EDGE_TOKEN) return true;
  if (!secureTokenMatches(req.headers["x-math3d-edge-token"], WEB_EDGE_TOKEN)) {
    json(res, 401, { code: "edge_token_required", error: "Authorized web edge is required." });
    return false;
  }
  return true;
}

function authorizeHostedWorkerRequest(req, res, pathname) {
  if (!SAGE_HOSTED_MODE || !pathname.startsWith("/api/worker/")) return true;
  const user = String(req.headers["x-math3d-worker-user"] || "");
  if (!/^[0-9a-f]{64}$/.test(user)) {
    json(res, 401, { code: "worker_identity_required", error: "Authorized worker identity is required." });
    return false;
  }
  if (pathname === "/api/worker/cgal/stop") {
    json(res, 403, { code: "global_stop_denied", error: "Global worker stop is unavailable in hosted mode." });
    return false;
  }
  if (req.method !== "POST" || /^\/api\/worker\/jobs\/[^/]+\/cancel$/.test(pathname)) return true;
  const now = Date.now();
  const recent = (hostedWorkerUsage.get(user) || []).filter((at) => at > now - 60_000);
  if (recent.length >= 10) {
    json(res, 429, { code: "worker_rate_limited", error: "Your worker request quota is exhausted.",
      retryAfterMs: 60_000 - (now - recent[0]) });
    return false;
  }
  recent.push(now);
  hostedWorkerUsage.set(user, recent);
  return true;
}

const diagnosticsState = {
  startupChecked: false,
  available: false,
  statusMessage: "Python worker diagnostics pending.",
  backend: undefined,
  version: undefined,
  protocol: undefined,
  command: undefined,
  args: undefined,
  logPath: path.join(ROOT_DIR, "output", "logs", "web-worker-proxy.log"),
  lastCheckAt: Date.now(),
  lastError: undefined,
};

function ensureDiagnosticsLogDir() {
  try {
    fs.mkdirSync(path.dirname(diagnosticsState.logPath), { recursive: true });
  } catch {
    // best effort
  }
}

function appendDiagnosticsLog(level, event, payload) {
  ensureDiagnosticsLogDir();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...payload,
  });
  try {
    fs.appendFileSync(diagnosticsState.logPath, `${line}\n`, "utf8");
  } catch {
    // best effort
  }
}

function classifyFailureCategory(rawMessage, code) {
  const text = String(rawMessage || "").toLowerCase();
  const codeText = String(code || "").toLowerCase();
  if (text.includes("timeout for jobid") || codeText.includes("timeout")) return "operation-timeout";
  if (
    text.includes("worker entrypoint not found") ||
    text.includes("worker executable not found") ||
    (text.includes("not found") && text.includes("worker")) ||
    (text.includes("enoent") && text.includes("worker"))
  ) {
    return "worker-missing";
  }
  if (
    text.includes("no module named") ||
    text.includes("modulenotfounderror") ||
    text.includes("importerror") ||
    text.includes("dll load failed")
  ) {
    return "dependency-load-failure";
  }
  if (
    text.includes("exited with code") ||
    text.includes("startup failed") ||
    text.includes("spawn") ||
    codeText.includes("startup")
  ) {
    return "startup-crash";
  }
  return "unknown";
}

function recordWorkerSuccess(fields = {}) {
  diagnosticsState.startupChecked = true;
  diagnosticsState.available = true;
  diagnosticsState.lastCheckAt = Date.now();
  diagnosticsState.lastError = undefined;
  if (fields.backend) diagnosticsState.backend = fields.backend;
  if (fields.version) diagnosticsState.version = fields.version;
  if (fields.protocol) diagnosticsState.protocol = fields.protocol;
  if (fields.command) diagnosticsState.command = fields.command;
  if (fields.args) diagnosticsState.args = fields.args;
  diagnosticsState.statusMessage = diagnosticsState.version
    ? `Python worker available (${diagnosticsState.version}${diagnosticsState.protocol ? `, ${diagnosticsState.protocol}` : ""}).`
    : "Python worker available.";
}

function recordWorkerFailure(error, context, code = "WORKER_OPERATION_FAILED") {
  const detail = String(error?.message || error || "Python worker failure");
  const category = classifyFailureCategory(detail, code);
  const fatal = category !== "operation-timeout";
  const message = `Python worker request failed (${context}). Check ${diagnosticsState.logPath}`;
  const diagError = {
    category,
    code,
    message,
    detail,
    context,
    fatal,
    at: Date.now(),
  };

  diagnosticsState.startupChecked = true;
  diagnosticsState.available = fatal ? false : diagnosticsState.available;
  diagnosticsState.lastCheckAt = diagError.at;
  diagnosticsState.lastError = diagError;
  diagnosticsState.statusMessage = message;
  appendDiagnosticsLog("error", "worker-failure", {
    category,
    code,
    context,
    detail,
    fatal,
  });
  return diagError;
}

function decodeFloat32(b64) {
  const buf = Buffer.from(String(b64 || ""), "base64");
  const arr = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  return Array.from(arr);
}

function decodeUint32(b64) {
  const buf = Buffer.from(String(b64 || ""), "base64");
  const arr = new Uint32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  return Array.from(arr);
}

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (typeof data === "string") return Buffer.from(data, "base64");
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return Buffer.alloc(0);
}

function resolvePythonExe() {
  const env = process.env.MATH3D_PYTHON;
  if (env && env.trim().length) return env;
  return process.platform === "win32" ? "python" : "python3";
}

function dedupePaths(candidates) {
  const out = [];
  const seen = new Set();
  for (const item of candidates) {
    const key = path.normalize(item).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function firstExistingPath(candidates) {
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function resolveWorkerScriptCandidates() {
  const fromEnv = String(process.env.MATH3D_WORKER_SCRIPT || "").trim();
  return dedupePaths([
    ...(fromEnv ? [path.resolve(fromEnv)] : []),
    path.join(ROOT_DIR, "python", "worker", "main.py"),
    path.join(ROOT_DIR, "dist", "python", "worker", "main.py"),
  ]);
}

function resolveWorkerExeCandidates() {
  const fromEnv = String(process.env.MATH3D_WORKER_EXE || "").trim();
  const localAppData = String(process.env.LOCALAPPDATA || "").trim();
  return dedupePaths([
    ...(fromEnv ? [path.resolve(fromEnv)] : []),
    path.join(ROOT_DIR, "build", "python-worker-dist", "worker", "worker.exe"),
    path.join(ROOT_DIR, "release", "win-unpacked", "resources", "python-worker", "worker.exe"),
    ...(localAppData
      ? [path.join(localAppData, "Programs", "Math3D", "resources", "python-worker", "worker.exe")]
      : []),
  ]);
}

function resolveWorkerLaunch() {
  const modeRaw = String(process.env.MATH3D_WORKER_MODE || process.env.MATH3D_PYTHON_WORKER_MODE || "auto").trim().toLowerCase();
  const mode = modeRaw === "python" || modeRaw === "exe" || modeRaw === "auto" ? modeRaw : "auto";

  if (mode === "python") {
    const scriptPath = firstExistingPath(resolveWorkerScriptCandidates());
    if (!scriptPath) throw new Error("Python worker entrypoint not found.");
    const pythonExe = resolvePythonExe();
    return {
      backend: "python-script",
      command: pythonExe,
      args: [scriptPath],
      pythonExe,
      scriptPath,
      exePath: undefined,
    };
  }

  if (mode === "exe") {
    const exePath = firstExistingPath(resolveWorkerExeCandidates());
    if (!exePath) throw new Error("Bundled worker executable not found.");
    return {
      backend: "bundled-exe",
      command: exePath,
      args: [],
      pythonExe: undefined,
      scriptPath: undefined,
      exePath,
    };
  }

  const exePath = firstExistingPath(resolveWorkerExeCandidates());
  if (exePath) {
    return {
      backend: "bundled-exe",
      command: exePath,
      args: [],
      pythonExe: undefined,
      scriptPath: undefined,
      exePath,
    };
  }

  const scriptPath = firstExistingPath(resolveWorkerScriptCandidates());
  if (!scriptPath) throw new Error("Python worker entrypoint not found.");
  const pythonExe = resolvePythonExe();
  return {
    backend: "python-script",
    command: pythonExe,
    args: [scriptPath],
    pythonExe,
    scriptPath,
    exePath: undefined,
  };
}

function toWorkerError(msg) {
  const nested = msg?.error;
  if (nested && typeof nested === "object") {
    return {
      code: String(nested.code || msg?.code || "WORKER_ERROR"),
      message: String(nested.message || msg?.message || "Python worker error"),
      details: nested.details || msg?.details || msg?.trace,
    };
  }
  return {
    code: String(msg?.code || "WORKER_ERROR"),
    message: String(msg?.message || msg?.error || "Python worker error"),
    details: msg?.details || msg?.trace,
  };
}

function workerErrorText(msg, fallback) {
  const err = toWorkerError(msg);
  if (!err.message || err.message === "Python worker error") return fallback;
  return `${err.code}: ${err.message}`;
}

class PythonWorkerClient {
  constructor(proc) {
    this.proc = proc;
    this.pending = new Map();
    this.stdoutBuffer = Buffer.alloc(0);
    this.pendingBinary = null;
    this.stderrTail = "";

    proc.stdout.on("data", (buf) => this.handleStdout(buf));
    proc.stderr.on("data", (buf) => {
      const text = String(buf || "");
      if (!text) return;
      this.stderrTail = (this.stderrTail + text).slice(-3000);
    });
    proc.on("exit", (code) => {
      const err = new Error(`Python worker exited with code ${code ?? "unknown"}`);
      for (const [, p] of this.pending) {
        clearTimeout(p.timeout);
        p.reject(err);
      }
      this.pending.clear();
    });
  }

  handleStdout(buf) {
    if (!buf || !buf.length) return;
    this.stdoutBuffer = this.stdoutBuffer.length ? Buffer.concat([this.stdoutBuffer, Buffer.from(buf)]) : Buffer.from(buf);

    while (true) {
      if (this.pendingBinary) {
        if (this.stdoutBuffer.length < this.pendingBinary.totalBytes) return;
        const payload = this.stdoutBuffer.subarray(0, this.pendingBinary.totalBytes);
        this.stdoutBuffer = this.stdoutBuffer.subarray(this.pendingBinary.totalBytes);
        const binaryPayloads = {};
        let offset = 0;
        for (const part of this.pendingBinary.parts) {
          const next = offset + part.bytes;
          binaryPayloads[part.name] = payload.subarray(offset, next);
          offset = next;
        }
        const msg = {
          ...this.pendingBinary.meta,
          binaryPayloads,
        };
        this.pendingBinary = null;
        this.resolveMessage(msg);
        continue;
      }

      const nl = this.stdoutBuffer.indexOf(10);
      if (nl < 0) return;
      const lineBuf = this.stdoutBuffer.subarray(0, nl);
      this.stdoutBuffer = this.stdoutBuffer.subarray(nl + 1);
      if (!lineBuf.length) continue;

      let msg = null;
      try {
        msg = JSON.parse(lineBuf.toString("utf8"));
      } catch {
        continue;
      }

      const binaryParts = Array.isArray(msg?.binary)
        ? msg.binary
            .map((p) => ({
              name: String(p?.name || ""),
              bytes: Number(p?.bytes || 0),
            }))
            .filter((p) => p.name && p.bytes > 0)
        : [];
      if (binaryParts.length && msg?.jobId) {
        const totalBytes = binaryParts.reduce((sum, p) => sum + p.bytes, 0);
        this.pendingBinary = {
          meta: msg,
          parts: binaryParts,
          totalBytes,
        };
        if (totalBytes === 0) {
          const merged = { ...msg, binaryPayloads: {} };
          this.pendingBinary = null;
          this.resolveMessage(merged);
        }
        continue;
      }

      this.resolveMessage(msg);
    }
  }

  resolveMessage(msg) {
    const jobId = msg?.jobId;
    if (!jobId) return;
    if (msg.type === "progress") {
      const pending = this.pending.get(jobId);
      if (pending?.onProgress) pending.onProgress(msg);
      return;
    }

    const pending = this.pending.get(jobId);
    if (!pending) return;
    clearTimeout(pending.timeout);
    this.pending.delete(jobId);

    if (msg.type === "error" || msg.ok === false) {
      const err = toWorkerError(msg);
      pending.reject(new Error(`${err.code}: ${err.message}`));
      return;
    }
    pending.resolve(msg);
  }

  request(job, timeoutMs = 180000, payloads = [], onProgress) {
    return new Promise((resolve, reject) => {
      const jobId = String(job?.jobId || "");
      if (!jobId) {
        reject(new Error("Missing jobId for Python worker request"));
        return;
      }
      const timeout = setTimeout(() => {
        this.pending.delete(jobId);
        reject(new Error(`Python worker timeout for jobId=${jobId}`));
      }, timeoutMs);
      this.pending.set(jobId, { resolve, reject, timeout, onProgress });
      this.proc.stdin.write(`${JSON.stringify(job)}\n`);
      for (const payload of payloads) {
        if (payload?.length) this.proc.stdin.write(payload);
      }
    });
  }

  async ping() {
    const jobId = `ping-${Date.now()}-${Math.random()}`;
    const res = await this.request({ type: "ping", jobId }, 15000);
    return { ok: res?.type === "pong" || res?.pong === true, pong: true };
  }

  async version() {
    const jobId = `version-${Date.now()}-${Math.random()}`;
    const res = await this.request({ type: "version", jobId }, 15000);
    return {
      version: String(res?.version || "unknown"),
      protocol: String(res?.protocol || "legacy"),
    };
  }

  async health() {
    const jobId = `health-${Date.now()}-${Math.random()}`;
    return this.request({ type: "health", jobId }, 15000);
  }

  async meshCgal(req) {
    const msg = {
      type: "mesh.generate",
      jobId: req.jobId,
      expr: req.f,
      iso: req.iso,
      bbox: req.domain,
      quality: {
        target_edge: req.quality?.target_edge,
        radiusBound: req.quality?.radiusBound,
      },
      scalar: req.scalars?.[0],
      verbose: req.verbose,
      preflightSamples: req.preflightSamples,
    };
    const res = await this.request(msg, 180000);
    if (!res || res.type !== "result") {
      return { ok: false, error: workerErrorText(res, "Unknown CGAL worker response") };
    }
    const positions = Array.isArray(res.positions) ? res.positions : res.positions_b64 ? decodeFloat32(res.positions_b64) : [];
    const indices = Array.isArray(res.indices) ? res.indices : res.indices_b64 ? decodeUint32(res.indices_b64) : [];
    if (!positions.length || !indices.length) {
      return { ok: false, error: "CGAL worker returned empty mesh" };
    }
    let scalars;
    if (res.scalar_b64) {
      scalars = [{ name: req.scalars?.[0] || "scalar", values: decodeFloat32(res.scalar_b64) }];
    }
    return {
      ok: true,
      positions,
      indices,
      scalars,
    };
  }

  async validateCgalMesh(req) {
    const positions = toBuffer(req.positions);
    const indices = toBuffer(req.indices);
    if (!positions.length || !indices.length)
      return { ok: false, error: "CGAL validation request missing buffers" };
    const response = await this.request({
      type: "mesh.validate", jobId: req.jobId, options: req.options || {},
      binary: [{ name: "positions", bytes: positions.length }, { name: "indices", bytes: indices.length }],
    }, 180000, [positions, indices]);
    if (!response || response.type !== "cgal_validate_result")
      return { ok: false, error: workerErrorText(response, "Unknown CGAL validation response") };
    const number = (value) => Number(value) || 0;
    return {
      ok: true,
      vertexCount: number(response.vertexCount), faceCount: number(response.faceCount),
      edgeCount: number(response.edgeCount), componentCount: number(response.componentCount),
      boundaryEdgeCount: number(response.boundaryEdgeCount),
      nonManifoldEdgeCount: number(response.nonManifoldEdgeCount),
      invalidFaceCount: number(response.invalidFaceCount),
      degenerateFaceCount: number(response.degenerateFaceCount),
      duplicateFaceCount: number(response.duplicateFaceCount),
      watertight: response.watertight === true, manifold: response.manifold === true,
      oriented: response.oriented === true,
      selfIntersection: {
        checked: response.selfIntersection?.checked === true,
        suspectedPairs: number(response.selfIntersection?.suspectedPairs),
        sampledFaces: number(response.selfIntersection?.sampledFaces),
        truncated: response.selfIntersection?.truncated === true,
        complete: response.selfIntersection?.complete === true,
        method: typeof response.selfIntersection?.method === "string" ? response.selfIntersection.method : undefined,
      },
      diagnostics: Array.isArray(response.diagnostics) ? response.diagnostics.map(String) : [],
      warnings: Array.isArray(response.warnings) ? response.warnings.map(String) : [],
    };
  }

  async repairCgalMesh(req) {
    const positions = toBuffer(req.positions);
    const indices = toBuffer(req.indices);
    if (!positions.length || !indices.length)
      return { ok: false, error: "CGAL repair request missing buffers" };
    const response = await this.request({
      type: "mesh.repair", jobId: req.jobId, options: req.options || {},
      binary: [{ name: "positions", bytes: positions.length }, { name: "indices", bytes: indices.length }],
    }, 180000, [positions, indices]);
    if (!response || response.type !== "cgal_repair_result")
      return { ok: false, error: workerErrorText(response, "Unknown CGAL repair response") };
    const pos = response.binaryPayloads?.positions;
    const idx = response.binaryPayloads?.indices;
    if (!pos || !idx) return { ok: false, error: "CGAL repair worker returned empty buffers" };
    const normals = response.binaryPayloads?.normals;
    const repair = response.repair && typeof response.repair === "object" ? response.repair : {};
    const number = (value) => Number(value) || 0;
    return {
      ok: true,
      positions_b64: Buffer.from(pos).toString("base64"),
      indices_b64: Buffer.from(idx).toString("base64"),
      normals_b64: normals ? Buffer.from(normals).toString("base64") : undefined,
      vertexCount: number(response.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: number(response.triCount) || Math.floor(idx.byteLength / 12),
      repair: {
        inputVertices: number(repair.inputVertices), inputFaces: number(repair.inputFaces),
        outputVertices: number(repair.outputVertices), outputFaces: number(repair.outputFaces),
        removedInvalidFaces: number(repair.removedInvalidFaces),
        removedDegenerateFaces: number(repair.removedDegenerateFaces),
        removedDuplicateFaces: number(repair.removedDuplicateFaces),
        removedUnusedVertices: number(repair.removedUnusedVertices),
        orientedComponents: number(repair.orientedComponents), filledHoles: number(repair.filledHoles),
        diagnostics: Array.isArray(repair.diagnostics) ? repair.diagnostics.map(String) : [],
        warnings: Array.isArray(repair.warnings) ? repair.warnings.map(String) : [],
      },
    };
  }

  async geodesicHeat(req) {
    const msg = {
      type: "geodesic.heat",
      jobId: req.jobId,
      mesh: req.mesh,
      source: req.source,
      target: req.target,
      options: req.options || {},
    };
    const res = await this.request(msg, 180000);
    if (!res || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown geodesic heat response") };
    }
    if (!Array.isArray(res.polyline)) {
      return { ok: false, error: "Geodesic heat returned empty polyline" };
    }
    return {
      ok: true,
      polyline: res.polyline,
      length: typeof res.length === "number" ? res.length : 0,
      phi_vertex: Array.isArray(res.phi_vertex) ? res.phi_vertex : undefined,
    };
  }

  async vtkMesh(op, req) {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "VTK mesh request missing buffers" };
    }
    const msg = {
      type: "mesh.transform",
      jobId: req.jobId,
      op,
      options: req.options || {},
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK worker response") };
    }
    const payloads = res.binaryPayloads || {};
    const pos = payloads.positions;
    const idx = payloads.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK worker returned empty buffers" };
    }
    const normals = payloads.normals;
    return {
      ok: true,
      positions_b64: Buffer.from(pos).toString("base64"),
      indices_b64: Buffer.from(idx).toString("base64"),
      normals_b64: normals ? Buffer.from(normals).toString("base64") : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkBoolean(req) {
    const positionsABuf = toBuffer(req.positionsA);
    const indicesABuf = toBuffer(req.indicesA);
    const positionsBBuf = toBuffer(req.positionsB);
    const indicesBBuf = toBuffer(req.indicesB);
    if (!positionsABuf.length || !indicesABuf.length || !positionsBBuf.length || !indicesBBuf.length) {
      return { ok: false, error: "VTK boolean request missing buffers" };
    }
    const msg = {
      type: "mesh.boolean",
      jobId: req.jobId,
      operation: req.operation,
      options: req.options || {},
      binary: [
        { name: "positionsA", bytes: positionsABuf.length },
        { name: "indicesA", bytes: indicesABuf.length },
        { name: "positionsB", bytes: positionsBBuf.length },
        { name: "indicesB", bytes: indicesBBuf.length },
      ],
    };
    const res = await this.request(msg, 180000, [positionsABuf, indicesABuf, positionsBBuf, indicesBBuf]);
    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK boolean response") };
    }
    const payloads = res.binaryPayloads || {};
    const pos = payloads.positions;
    const idx = payloads.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK boolean returned empty buffers" };
    }
    const normals = payloads.normals;
    return {
      ok: true,
      positions_b64: Buffer.from(pos).toString("base64"),
      indices_b64: Buffer.from(idx).toString("base64"),
      normals_b64: normals ? Buffer.from(normals).toString("base64") : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkPreviewImplicit(req, onProgress) {
    const msg = {
      type: "mesh.preview",
      jobId: req.jobId,
      expr: req.expr,
      iso: req.iso,
      bbox: req.domain,
      resolution: req.resolution,
      targetFaces: req.targetFaces,
      targetReduction: req.targetReduction,
    };
    const res = await this.request(msg, 180000, [], onProgress);
    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK preview response") };
    }
    const payloads = res.binaryPayloads || {};
    const pos = payloads.positions;
    const idx = payloads.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK preview returned empty buffers" };
    }
    const normals = payloads.normals;
    return {
      ok: true,
      positions_b64: Buffer.from(pos).toString("base64"),
      indices_b64: Buffer.from(idx).toString("base64"),
      normals_b64: normals ? Buffer.from(normals).toString("base64") : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkVolumeSlice(req) {
    const scalarsBuf = toBuffer(req.scalars);
    if (!scalarsBuf.length) {
      return { ok: false, error: "VTK volume slice request missing scalars buffer" };
    }
    const msg = {
      type: "volume.slice",
      jobId: req.jobId,
      dims: req.dims,
      axis: req.axis,
      index: req.index,
      spacing: req.spacing,
      origin: req.origin,
      plane: req.plane,
      window: req.window,
      binary: [{ name: "scalars", bytes: scalarsBuf.length }],
    };
    const res = await this.request(msg, 180000, [scalarsBuf]);
    if (!res || res.type !== "volume_slice_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume slice response") };
    }
    const payloads = res.binaryPayloads || {};
    const data = payloads.data;
    if (!data) {
      return { ok: false, error: "VTK volume slice returned empty buffer" };
    }
    return {
      ok: true,
      data_b64: Buffer.from(data).toString("base64"),
      width: Number(res.width) || 0,
      height: Number(res.height) || 0,
      format: "rgba8",
      min: typeof res.min === "number" ? res.min : undefined,
      max: typeof res.max === "number" ? res.max : undefined,
    };
  }

  async vtkVolumeIsosurface(req) {
    const scalarsBuf = toBuffer(req.scalars);
    if (!scalarsBuf.length) {
      return { ok: false, error: "VTK volume isosurface request missing scalars buffer" };
    }
    const msg = {
      type: "volume.isosurface",
      jobId: req.jobId,
      dims: req.dims,
      iso: req.iso,
      spacing: req.spacing,
      origin: req.origin,
      binary: [{ name: "scalars", bytes: scalarsBuf.length }],
    };
    const res = await this.request(msg, 180000, [scalarsBuf]);
    if (!res || res.type !== "volume_isosurface_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume isosurface response") };
    }
    const payloads = res.binaryPayloads || {};
    const pos = payloads.positions;
    const idx = payloads.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK volume isosurface returned empty buffers" };
    }
    const normals = payloads.normals;
    return {
      ok: true,
      positions_b64: Buffer.from(pos).toString("base64"),
      indices_b64: Buffer.from(idx).toString("base64"),
      normals_b64: normals ? Buffer.from(normals).toString("base64") : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkVolumeDistance(req) {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "VTK volume distance request missing mesh buffers" };
    }
    const msg = {
      type: "volume.distance",
      jobId: req.jobId,
      dims: req.dims,
      spacing: req.spacing,
      origin: req.origin,
      signed: req.signed,
      windingNumber: req.windingNumber,
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    if (!res || res.type !== "volume_distance_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume distance response") };
    }
    const payloads = res.binaryPayloads || {};
    const scalars = payloads.scalars;
    if (!scalars) {
      return { ok: false, error: "VTK volume distance returned empty buffer" };
    }
    return {
      ok: true,
      scalars_b64: Buffer.from(scalars).toString("base64"),
      dims: Array.isArray(res.dims) && res.dims.length === 3 ? res.dims : req.dims,
    };
  }

  async vtkVolumeStreamlines(req) {
    const vectorsBuf = toBuffer(req.vectors);
    if (!vectorsBuf.length) {
      return { ok: false, error: "VTK streamlines request missing vectors buffer" };
    }
    const msg = {
      type: "volume.streamlines",
      jobId: req.jobId,
      dims: req.dims,
      spacing: req.spacing,
      origin: req.origin,
      seeds: req.seeds,
      stepSize: req.stepSize,
      maxSteps: req.maxSteps,
      maxLength: req.maxLength,
      binary: [{ name: "vectors", bytes: vectorsBuf.length }],
    };
    const res = await this.request(msg, 180000, [vectorsBuf]);
    if (!res || res.type !== "volume_streamlines_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK streamlines response") };
    }
    if (!Array.isArray(res.lines)) {
      return { ok: false, error: "VTK streamlines returned empty data" };
    }
    return { ok: true, lines: res.lines };
  }

  kill() {
    this.proc.kill();
  }
}

let workerSingleton = null;
let workerSpawnPromise = null;
let lastLaunchConfig = null;

async function getPythonWorker() {
  if (workerSingleton) return workerSingleton;
  if (workerSpawnPromise) return workerSpawnPromise;

  workerSpawnPromise = (async () => {
    const launch = resolveWorkerLaunch();
    lastLaunchConfig = launch;
    const proc = spawn(launch.command, launch.args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env },
      cwd: ROOT_DIR,
    });

    const worker = new PythonWorkerClient(proc);
    proc.on("exit", () => {
      if (workerSingleton === worker) workerSingleton = null;
    });
    proc.on("error", () => {
      if (workerSingleton === worker) workerSingleton = null;
    });

    const ping = await worker.ping();
    if (!ping.ok) throw new Error(`Python worker ping failed (${launch.backend})`);
    const version = await worker.version();
    await worker.health();

    recordWorkerSuccess({
      backend: launch.backend,
      version: version.version,
      protocol: version.protocol,
      command: launch.command,
      args: launch.args,
    });
    appendDiagnosticsLog("info", "startup-ok", {
      backend: launch.backend,
      command: launch.command,
      args: launch.args,
      version: version.version,
      protocol: version.protocol,
    });

    workerSingleton = worker;
    return worker;
  })();

  try {
    return await workerSpawnPromise;
  } finally {
    workerSpawnPromise = null;
  }
}

function stopPythonWorker() {
  if (!workerSingleton) return;
  try {
    workerSingleton.kill();
  } finally {
    workerSingleton = null;
  }
}

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, limitBytes = BODY_LIMIT_BYTES) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > limitBytes) {
        reject(new Error(`Request body too large (limit=${limitBytes} bytes)`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error(`Invalid JSON body: ${error?.message || error}`));
      }
    });
  });
}

const SAGE_POLYNOMIAL_OPERATIONS = new Set(["sage.polynomial.factor", "sage.polynomial.roots_exact"]);
const SAGE_SYMBOLIC_OPERATIONS = new Set([
  "sage.symbolic.simplify", "sage.symbolic.factor", "sage.symbolic.expand", "sage.symbolic.solve",
  "sage.symbolic.gradient", "sage.symbolic.hessian", "sage.symbolic.singularities",
]);

function isLoopbackRequest(req) {
  const address = String(req.socket.remoteAddress || "");
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address)) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return ["localhost", "127.0.0.1"].includes(parsed.hostname) &&
      ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function localSageWorker() {
  const workerPath = path.join(ROOT_DIR, "dist", "main", "python", "sagePolynomialWorker.js");
  if (!fs.existsSync(workerPath)) {
    throw new Error("Local Sage worker is not built. Run npm run build:main and restart the web proxy.");
  }
  return require(workerPath);
}

function localSageSymbolicWorker() {
  const workerPath = path.join(ROOT_DIR, "dist", "main", "python", "sageSymbolicWorker.js");
  if (!fs.existsSync(workerPath)) {
    throw new Error("Local Sage symbolic worker is not built. Run npm run build:main and restart the web proxy.");
  }
  return require(workerPath);
}

async function handleSageRoute(req, res, pathname) {
  if (!isLoopbackRequest(req)) {
    json(res, 403, { ok: false, error: "Local Sage operations accept only same-machine requests." });
    return;
  }
  if (req.method === "GET" && pathname === "/api/sage/health") {
    try {
      localSageWorker();
      localSageSymbolicWorker();
      const version = await new Promise((resolve, reject) => {
        const child = spawn("wsl.exe", ["-d", "Ubuntu", "--exec", "/usr/bin/sage", "--version"],
          { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
        let output = "";
        const timer = setTimeout(() => child.kill(), 12_000);
        child.stdout.on("data", (chunk) => { output += chunk.toString().slice(0, 256); });
        child.once("error", (error) => { clearTimeout(timer); reject(error); });
        child.once("close", (code) => {
          clearTimeout(timer);
          if (code === 0) resolve(output.trim() || "installed");
          else reject(new Error("SageMath is unavailable in WSL Ubuntu."));
        });
      });
      json(res, 200, { engine: "sagemath", available: true, status: `Local WSL ${version}`,
        operations: [...SAGE_POLYNOMIAL_OPERATIONS, ...SAGE_SYMBOLIC_OPERATIONS] });
    } catch (error) {
      json(res, 200, { engine: "sagemath", available: false, status: String(error?.message || error),
        operations: [...SAGE_POLYNOMIAL_OPERATIONS, ...SAGE_SYMBOLIC_OPERATIONS] });
    }
    return;
  }
  if (req.method !== "POST" || !["/api/sage/run", "/api/sage/cancel"].includes(pathname)) {
    json(res, 404, { ok: false, error: "Unknown local Sage route." });
    return;
  }
  if (!/^application\/json(?:\s*;|\s*$)/i.test(String(req.headers["content-type"] || ""))) {
    json(res, 415, { ok: false, error: "JSON content type is required." });
    return;
  }
  try {
    const body = await readJsonBody(req, 4096);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      json(res, 400, { ok: false, error: "A JSON object is required." });
      return;
    }
    if (pathname === "/api/sage/cancel") {
      if (typeof body.jobId !== "string") {
        json(res, 400, { ok: false, error: "A Sage job identifier is required." });
        return;
      }
      json(res, 200, { ok: localSageWorker().cancelSagePolynomialJob(body.jobId) ||
        localSageSymbolicWorker().cancelSageSymbolicJob(body.jobId) });
      return;
    }
    if (!(SAGE_POLYNOMIAL_OPERATIONS.has(body.operation) || SAGE_SYMBOLIC_OPERATIONS.has(body.operation)) || !body.params ||
        typeof body.params !== "object" || Array.isArray(body.params)) {
      json(res, 400, { ok: false, error: "This Sage operation requires the separate Docker service." });
      return;
    }
    const result = SAGE_POLYNOMIAL_OPERATIONS.has(body.operation)
      ? await localSageWorker().runSagePolynomialJob(body.operation, body.params, body.jobId)
      : await localSageSymbolicWorker().runSageSymbolicJob(body.operation, body.params, body.jobId);
    json(res, 200, result);
  } catch (error) {
    const message = String(error?.message || error);
    const status = /already running/i.test(message) ? 409 :
      /coefficients|identifier|Invalid JSON|body too large|expression|variable|syntax|literal|exponent|equation/i.test(message) ? 400 : 503;
    json(res, status, { ok: false, error: message });
  }
}

function nextJobId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const COMPUTE_JOB_LIMIT = 100;
const computeJobs = new Map();

function computeJobSnapshot(job) {
  return {
    jobId: job.jobId,
    operation: job.operation,
    inputHash: job.inputHash,
    sceneId: job.sceneId,
    sceneSchemaVersion: job.sceneSchemaVersion,
    status: job.status,
    progress: job.progress,
    phase: job.phase,
    message: job.message,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    engine: job.engine,
    result: job.result,
    error: job.error,
    diagnostics: job.diagnostics,
  };
}

function pruneComputeJobs() {
  if (computeJobs.size < COMPUTE_JOB_LIMIT) return;
  const terminal = [...computeJobs.values()]
    .filter((job) => job.status === "succeeded" || job.status === "failed" || job.status === "cancelled")
    .sort((a, b) => a.updatedAt - b.updatedAt);
  while (computeJobs.size >= COMPUTE_JOB_LIMIT && terminal.length) {
    computeJobs.delete(terminal.shift().jobId);
  }
}

function validateVtkPreviewJobBody(body) {
  if (!body || body.operation !== "vtk.preview-implicit") return "Unsupported compute job operation.";
  if (typeof body.inputHash !== "string" || !body.inputHash.trim()) return "Compute job inputHash is required.";
  if (typeof body.sceneId !== "string" || !body.sceneId.trim()) return "Compute job sceneId is required.";
  if (!Number.isInteger(body.sceneSchemaVersion) || body.sceneSchemaVersion < 1) {
    return "Compute job sceneSchemaVersion is invalid.";
  }
  const parameters = body.parameters;
  if (!parameters || typeof parameters !== "object" || typeof parameters.expr !== "string") {
    return "Compute job parameters are invalid.";
  }
  return null;
}

async function executeComputeJob(job) {
  if (job.status !== "queued") return;
  job.status = "running";
  job.progress = 1;
  job.phase = "starting";
  job.message = "Starting desktop worker.";
  job.updatedAt = Date.now();
  try {
    const worker = await getPythonWorker();
    if (job.status === "cancelled") return;
    job.engine = {
      id: "math3d-python-worker",
      version: String(diagnosticsState.version || "unknown"),
    };
    const result = await worker.vtkPreviewImplicit({ ...job.parameters, jobId: job.jobId }, (progress) => {
      if (job.status === "cancelled") return;
      const pct = Number(progress?.pct);
      if (Number.isFinite(pct)) job.progress = Math.max(job.progress, Math.min(99, Math.max(1, Math.round(pct))));
      job.phase = String(progress?.phase || job.phase || "running");
      job.message = String(progress?.msg || progress?.message || job.message || "Computing mesh.");
      job.updatedAt = Date.now();
    });
    if (job.status === "cancelled") return;
    if (!result.ok) throw new Error(result.error || "VTK preview job failed");
    job.status = "succeeded";
    job.progress = 100;
    job.phase = "complete";
    job.message = "Computed mesh is ready.";
    job.result = result;
    recordWorkerSuccess();
  } catch (error) {
    if (job.status === "cancelled") return;
    job.status = "failed";
    job.phase = "failed";
    job.error = String(error?.message || error || "Compute job failed");
    job.message = job.error;
    job.diagnostics = [job.error];
  } finally {
    job.updatedAt = Date.now();
  }
}

async function handleRoute(req, res, pathname) {
  if (pathname.startsWith("/api/sage-private/")) {
    if (sagePrivateSessions ? !sagePrivateSessions.originAllowed(req) : !isLoopbackRequest(req))
      return json(res, 403, { code: "forbidden", error: "Private Sage request origin is not allowed." });
    if (!["/api/sage-private/health", "/api/sage-private/run", "/api/sage-private/cancel",
      "/api/sage-private/session", "/api/sage-private/logout"].includes(pathname))
      return json(res, 404, { code: "not_found", error: "Unknown private Sage route." });
    if (pathname === "/api/sage-private/session" && req.method === "GET")
      return json(res, 200, sagePrivateSessions
        ? (sagePrivateSessions.readSession(req) ? sagePrivateSessions.status(sagePrivateSessions.readSession(req)) : { authenticated: false })
        : { authenticated: false, mode: "local" });
    if (pathname === "/api/sage-private/session" && req.method === "POST") {
      if (!sagePrivateSessions) return json(res, 404, { code: "hosted_mode_disabled", error: "Hosted Sage sessions are not enabled." });
      let body;
      try { body = await readJsonBody(req, 1024); }
      catch { return json(res, 400, { code: "invalid_input", error: "A valid access key request is required." }); }
      let result;
      try { result = sagePrivateSessions.login(body?.accessKey,
        WEB_EDGE_TOKEN ? String(req.headers["x-math3d-client-ip"] || req.socket.remoteAddress || "unknown")
          : req.socket.remoteAddress || "unknown"); }
      catch { return json(res, 503, { code: "policy_store_unavailable", error: "Sage web session policy state is unavailable." }); }
      if (result.code) return json(res, result.status, { code: result.code, error: "Sage web session authorization failed." });
      res.setHeader("Set-Cookie", result.cookie);
      return json(res, 200, { authenticated: true, userId: result.userId, expiresAt: result.expiresAt,
        limits: sagePrivateSessions.status(result).limits });
    }
    if (pathname === "/api/sage-private/logout" && req.method === "POST") {
      if (!sagePrivateSessions) return json(res, 404, { code: "hosted_mode_disabled", error: "Hosted Sage sessions are not enabled." });
      try { res.setHeader("Set-Cookie", sagePrivateSessions.logout(sagePrivateSessions.readSession(req))); }
      catch { return json(res, 503, { code: "policy_store_unavailable", error: "Sage web session policy state is unavailable." }); }
      return json(res, 200, { authenticated: false });
    }
    const session = sagePrivateSessions?.readSession(req);
    if (sagePrivateSessions && !session)
      return json(res, 401, { code: "session_required", error: "Connect a hosted Sage web session in Compute → Runtimes." });
    const suffix = pathname.slice("/api/sage-private".length);
    if ((suffix === "/health" && req.method !== "GET") ||
        (suffix !== "/health" && req.method !== "POST"))
      return json(res, 405, { code: "method_not_allowed", error: "Unsupported private Sage method." });
    if (!SAGE_PRIVATE_TOKEN) return json(res, req.method === "GET" ? 200 : 503,
      req.method === "GET" ? { engine: "sagemath", available: false, status: "Private gateway credential is not configured in the web server.", operations: [] }
        : { code: "gateway_not_configured", error: "Private gateway credential is not configured in the web server." });
    if (!SAGE_PRIVATE_URL_SAFE) return json(res, req.method === "GET" ? 200 : 503,
      req.method === "GET" ? { engine: "sagemath", available: false, status: "Private gateway requires HTTPS outside this machine.", operations: [] }
        : { code: "gateway_insecure_url", error: "Private gateway requires HTTPS outside this machine." });
    let lease;
    try {
      const body = req.method === "POST" ? await readJsonBody(req, 8192) : undefined;
      if (session && suffix === "/run") {
        try { lease = sagePrivateSessions.acquire(session.userId, body?.jobId); }
        catch { return json(res, 503, { code: "policy_store_unavailable", error: "Sage web quota state is unavailable." }); }
        if (lease.code) return json(res, lease.status, { code: lease.code,
          error: lease.code === "user_rate_limited" ? "Your Sage request quota is exhausted."
            : lease.code === "user_concurrency_limited" ? "Your Sage concurrent-job limit is reached."
              : "This Sage job cannot start.", ...(lease.retryAfterMs ? { retryAfterMs: lease.retryAfterMs } : {}) });
      }
      if (session && suffix === "/cancel" && !sagePrivateSessions.ownsJob(session.userId, body?.jobId))
        return json(res, 404, { code: "job_not_found", error: "This Sage job is not active in your session." });
      const upstream = await fetch(`${SAGE_PRIVATE_URL}${suffix}`, { method: req.method,
        headers: { authorization: `Bearer ${SAGE_PRIVATE_TOKEN}`, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(25000) });
      const payload = await upstream.json();
      if (suffix === "/health" && !upstream.ok) return json(res, 200, { engine: "sagemath", available: false,
        status: `${payload.code || "gateway_error"}: ${payload.error || "Private gateway discovery failed."}`, operations: [] });
      return json(res, upstream.status, payload);
    } catch {
      return json(res, suffix === "/health" ? 200 : 502, suffix === "/health"
        ? { engine: "sagemath", available: false, status: "Private Sage gateway is unreachable.", operations: [] }
        : { code: "gateway_unavailable", error: "Private Sage gateway is unreachable." });
    } finally {
      try { lease?.release?.(); }
      catch { appendDiagnosticsLog("error", "sage-web-policy-store", { code: "POLICY_STORE_UNAVAILABLE" }); }
    }
  }
  if (pathname.startsWith("/api/sage/")) {
    await handleSageRoute(req, res, pathname);
    return;
  }
  if (req.method === "GET" && pathname === "/api/worker/diagnostics") {
    json(res, 200, { ...diagnosticsState });
    return;
  }

  if (req.method === "POST" && pathname === "/api/worker/cgal/stop") {
    stopPythonWorker();
    json(res, 200, { ok: true });
    return;
  }

  try {
    if (req.method === "POST" && pathname === "/api/worker/jobs") {
      const body = await readJsonBody(req);
      const validationError = validateVtkPreviewJobBody(body);
      if (validationError) {
        json(res, 400, { ok: false, error: validationError });
        return;
      }
      const jobId = String(body.jobId || nextJobId("mobile-vtk-preview"));
      const existing = computeJobs.get(jobId);
      if (existing) {
        if (SAGE_HOSTED_MODE && existing.owner !== req.headers["x-math3d-worker-user"])
          return json(res, 404, { ok: false, error: "Compute job was not found." });
        json(res, 200, computeJobSnapshot(existing));
        return;
      }
      pruneComputeJobs();
      if (computeJobs.size >= COMPUTE_JOB_LIMIT) {
        json(res, 503, { ok: false, error: "Compute job queue is full." });
        return;
      }
      const now = Date.now();
      const job = {
        jobId,
        ...(SAGE_HOSTED_MODE ? { owner: req.headers["x-math3d-worker-user"] } : {}),
        operation: "vtk.preview-implicit",
        inputHash: body.inputHash.trim(),
        sceneId: body.sceneId.trim(),
        sceneSchemaVersion: body.sceneSchemaVersion,
        parameters: body.parameters,
        status: "queued",
        progress: 0,
        phase: "queued",
        message: "Waiting for desktop worker.",
        createdAt: now,
        updatedAt: now,
        diagnostics: [],
      };
      computeJobs.set(jobId, job);
      setImmediate(() => void executeComputeJob(job));
      json(res, 202, computeJobSnapshot(job));
      return;
    }

    const computeJobMatch = pathname.match(/^\/api\/worker\/jobs\/([^/]+)$/);
    if (req.method === "GET" && computeJobMatch) {
      const jobId = decodeURIComponent(computeJobMatch[1]);
      const job = computeJobs.get(jobId);
      if (!job || (SAGE_HOSTED_MODE && job.owner !== req.headers["x-math3d-worker-user"])) {
        json(res, 404, { ok: false, error: `Compute job '${jobId}' was not found.` });
        return;
      }
      json(res, 200, computeJobSnapshot(job));
      return;
    }

    const computeJobCancelMatch = pathname.match(/^\/api\/worker\/jobs\/([^/]+)\/cancel$/);
    if (req.method === "POST" && computeJobCancelMatch) {
      const jobId = decodeURIComponent(computeJobCancelMatch[1]);
      const job = computeJobs.get(jobId);
      if (!job || (SAGE_HOSTED_MODE && job.owner !== req.headers["x-math3d-worker-user"])) {
        json(res, 404, { ok: false, error: `Compute job '${jobId}' was not found.` });
        return;
      }
      if (job.status === "queued" || job.status === "running") {
        const wasRunning = job.status === "running";
        job.status = "cancelled";
        job.phase = "cancelled";
        job.message = "Cancelled by the mobile client.";
        job.updatedAt = Date.now();
        if (wasRunning) stopPythonWorker();
      }
      json(res, 200, computeJobSnapshot(job));
      return;
    }

    if (req.method === "GET" && pathname === "/api/worker/cgal/health") {
      const worker = await getPythonWorker();
      const result = await worker.health();
      if (result?.ok === false) {
        const diag = recordWorkerFailure(result?.error || "CGAL worker health failed", "web:cgal:health", "WORKER_HEALTH_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/cgal/ping") {
      const worker = await getPythonWorker();
      const result = await worker.ping();
      recordWorkerSuccess();
      json(res, 200, { ok: true, pong: !!result.pong });
      return;
    }

    if (req.method === "GET" && pathname === "/api/worker/cgal/version") {
      const worker = await getPythonWorker();
      const result = await worker.version();
      recordWorkerSuccess({ version: result.version, protocol: result.protocol });
      json(res, 200, {
        ok: true,
        version: result.version,
        protocol: result.protocol,
        serverVersion: SERVER_VERSION,
        engine: { id: "math3d-python-worker", version: result.version },
        capabilities: WORKER_CAPABILITIES,
      });
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/cgal/mesh") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const payload = {
        ...body,
        jobId: String(body?.jobId || nextJobId("cgal-mesh")),
      };
      const result = await worker.meshCgal(payload);
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:cgal:mesh", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" &&
        ["/api/worker/cgal/validate", "/api/worker/cgal/repair"].includes(pathname)) {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const kind = pathname.endsWith("/validate") ? "validate" : "repair";
      const payload = {
        jobId: String(body?.jobId || nextJobId(`cgal-${kind}`)),
        positions: toBuffer(body?.positions_b64),
        indices: toBuffer(body?.indices_b64),
        options: body?.options || {},
      };
      const result = kind === "validate"
        ? await worker.validateCgalMesh(payload) : await worker.repairCgalMesh(payload);
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, `web:cgal:${kind}`, "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/cgal/geodesic-heat") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const payload = {
        ...body,
        jobId: String(body?.jobId || nextJobId("geodesic-heat")),
      };
      const result = await worker.geodesicHeat(payload);
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:cgal:geodesic-heat", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/vtk/clean") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkMesh("vtk_clean_normals", {
        jobId: String(body?.jobId || nextJobId("vtk-clean")),
        positions: toBuffer(body?.positions_b64),
        indices: toBuffer(body?.indices_b64),
        options: body?.options || {},
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:vtk:clean", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/vtk/decimate") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkMesh("vtk_decimate", {
        jobId: String(body?.jobId || nextJobId("vtk-decimate")),
        positions: toBuffer(body?.positions_b64),
        indices: toBuffer(body?.indices_b64),
        options: body?.options || {},
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:vtk:decimate", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/vtk/smooth") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkMesh("vtk_smooth", {
        jobId: String(body?.jobId || nextJobId("vtk-smooth")),
        positions: toBuffer(body?.positions_b64),
        indices: toBuffer(body?.indices_b64),
        options: body?.options || {},
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:vtk:smooth", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/vtk/boolean") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkBoolean({
        jobId: String(body?.jobId || nextJobId("vtk-boolean")),
        operation: String(body?.operation || "union"),
        positionsA: toBuffer(body?.positionsA_b64),
        indicesA: toBuffer(body?.indicesA_b64),
        positionsB: toBuffer(body?.positionsB_b64),
        indicesB: toBuffer(body?.indicesB_b64),
        options: body?.options || {},
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:vtk:boolean", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/vtk/preview") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const payload = {
        ...body,
        jobId: String(body?.jobId || nextJobId("vtk-preview")),
      };
      const result = await worker.vtkPreviewImplicit(payload);
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:vtk:preview", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/volume/slice") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkVolumeSlice({
        ...body,
        jobId: String(body?.jobId || nextJobId("volume-slice")),
        scalars: toBuffer(body?.scalars_b64),
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:volume:slice", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/volume/isosurface") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkVolumeIsosurface({
        ...body,
        jobId: String(body?.jobId || nextJobId("volume-isosurface")),
        scalars: toBuffer(body?.scalars_b64),
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:volume:isosurface", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/volume/distance") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkVolumeDistance({
        ...body,
        jobId: String(body?.jobId || nextJobId("volume-distance")),
        positions: toBuffer(body?.positions_b64),
        indices: toBuffer(body?.indices_b64),
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:volume:distance", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/worker/volume/streamlines") {
      const body = await readJsonBody(req);
      const worker = await getPythonWorker();
      const result = await worker.vtkVolumeStreamlines({
        ...body,
        jobId: String(body?.jobId || nextJobId("volume-streamlines")),
        vectors: toBuffer(body?.vectors_b64),
      });
      if (!result.ok) {
        const diag = recordWorkerFailure(result.error, "web:volume:streamlines", "WORKER_OPERATION_FAILED");
        json(res, 200, { ok: false, error: diag.message });
        return;
      }
      recordWorkerSuccess();
      json(res, 200, result);
      return;
    }
  } catch (error) {
    const code = diagnosticsState.startupChecked ? "WORKER_OPERATION_FAILED" : "WORKER_STARTUP_FAILED";
    const diag = recordWorkerFailure(error, "web:proxy", code);
    if (!diagnosticsState.backend && lastLaunchConfig?.backend) diagnosticsState.backend = lastLaunchConfig.backend;
    if (!diagnosticsState.command && lastLaunchConfig?.command) diagnosticsState.command = lastLaunchConfig.command;
    if (!diagnosticsState.args && lastLaunchConfig?.args) diagnosticsState.args = lastLaunchConfig.args;
    json(res, 500, { ok: false, error: diag.message, detail: diag.detail });
    return;
  }

  json(res, 404, { ok: false, error: `Unknown route: ${req.method || "GET"} ${pathname}` });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  if (!authorizeWebEdgeRequest(req, res)) return;
  if (req.method === "OPTIONS") {
    if (url.pathname.startsWith("/api/sage/") || url.pathname.startsWith("/api/sage-private/")) {
      const hostedPrivate = url.pathname.startsWith("/api/sage-private/") && sagePrivateSessions;
      if (hostedPrivate ? !sagePrivateSessions.originAllowed(req) : !isLoopbackRequest(req)) {
        json(res, 403, { code: "forbidden", error: "Sage request origin is not allowed." });
        return;
      }
      res.writeHead(204, {
        ...(req.headers.origin ? { "Access-Control-Allow-Origin": String(req.headers.origin), Vary: "Origin" } : {}),
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end();
    return;
  }

  if (!authorizeMobilePairingRequest(req, res)) return;
  if (!authorizeHostedWorkerRequest(req, res, url.pathname)) return;

  await handleRoute(req, res, url.pathname);
});

server.listen(PORT, HOST, () => {
  ensureDiagnosticsLogDir();
  appendDiagnosticsLog("info", "proxy-start", {
    host: HOST,
    port: PORT,
    rootDir: ROOT_DIR,
    mode: String(process.env.MATH3D_WORKER_MODE || process.env.MATH3D_PYTHON_WORKER_MODE || "auto"),
    python: resolvePythonExe(),
  });
  console.log(`[web-worker-proxy] listening on http://${HOST}:${PORT}`);
});

function shutdown(signal) {
  try {
    appendDiagnosticsLog("info", "proxy-stop", { signal });
  } catch {
    // ignore
  }
  try {
    stopPythonWorker();
  } finally {
    server.close(() => process.exit(0));
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("uncaughtException", (error) => {
  const diag = recordWorkerFailure(error, "web:proxy:uncaughtException", "WEB_PROXY_UNCAUGHT_EXCEPTION");
  console.error("[web-worker-proxy] uncaughtException", diag.detail);
});

process.on("unhandledRejection", (reason) => {
  const diag = recordWorkerFailure(reason, "web:proxy:unhandledRejection", "WEB_PROXY_UNHANDLED_REJECTION");
  console.error("[web-worker-proxy] unhandledRejection", diag.detail);
});
