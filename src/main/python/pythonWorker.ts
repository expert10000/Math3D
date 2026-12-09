import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { mainDebugLog } from "../debugLog";
import { recordPythonWorkerRuntimeEvent, recordPythonWorkerSuccess } from "./pythonWorkerDiagnostics";
import { WorkerAdmissionQueue, WorkerRestartBudget } from "./workerRuntimePolicy";
import type {
  CgalMeshRequest,
  CgalMeshResponse,
  CgalBooleanMeshRequest,
  CgalBooleanMeshResponse,
  CgalRepairMeshRequest,
  CgalRepairMeshResponse,
  CgalRemeshMeshRequest,
  CgalRemeshMeshResponse,
  CgalValidateMeshRequest,
  CgalValidateMeshResponse,
  GeodesicHeatRequest,
  GeodesicHeatResponse,
  GeodesicSurfacePathRequest,
  GeodesicSurfacePathResponse,
} from "../ipc/cgalMeshIpc";

export type PythonWorkerError = {
  code: string;
  message: string;
  details?: unknown;
};

export type PythonWorkerBackend = "python-script" | "bundled-exe";

export type PythonWorkerStartupStatus =
  | {
      ok: true;
      backend: PythonWorkerBackend;
      command: string;
      args: string[];
      pythonExe?: string;
      scriptPath?: string;
      exePath?: string;
      version: string;
      protocol: string;
    }
  | {
      ok: false;
      backend?: PythonWorkerBackend;
      command?: string;
      args?: string[];
      pythonExe?: string;
      scriptPath?: string;
      exePath?: string;
      error: PythonWorkerError;
    };

export type VtkMeshOp = "vtk_clean_normals" | "vtk_decimate" | "vtk_smooth";
export type VtkBooleanOp = "union" | "difference" | "intersection" | "imprint";
export type VtkMeshRequest = {
  jobId: string;
  positions: ArrayBuffer | ArrayBufferView | Buffer;
  indices: ArrayBuffer | ArrayBufferView | Buffer;
  options?: {
    targetReduction?: number;
    targetFaces?: number;
    iterations?: number;
    passband?: number;
    computeNormals?: boolean;
  };
};
export type VtkBooleanRequest = {
  jobId: string;
  positionsA: ArrayBuffer | ArrayBufferView | Buffer;
  indicesA: ArrayBuffer | ArrayBufferView | Buffer;
  positionsB: ArrayBuffer | ArrayBufferView | Buffer;
  indicesB: ArrayBuffer | ArrayBufferView | Buffer;
  operation: VtkBooleanOp;
  options?: {
    computeNormals?: boolean;
    curveRadius?: number;
  };
};
export type VtkMeshResponse =
  | {
      ok: true;
      positions: ArrayBuffer;
      indices: ArrayBuffer;
      normals?: ArrayBuffer;
      vertexCount: number;
      triCount: number;
    }
  | { ok: false; error: string };

export type VtkPreviewRequest = {
  jobId: string;
  expr: string;
  iso: number;
  domain: { min: [number, number, number]; max: [number, number, number] };
  resolution: number;
  targetFaces?: number;
  targetReduction?: number;
};

export type VtkVolumeSliceRequest = {
  jobId: string;
  dims: [number, number, number];
  scalars: ArrayBuffer | ArrayBufferView | Buffer;
  axis?: "x" | "y" | "z";
  index?: number;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  plane?: {
    center: [number, number, number];
    normal: [number, number, number];
    u: [number, number, number];
    v: [number, number, number];
    width: number;
    height: number;
    resolution?: [number, number];
  };
  window?: { low: number; high: number };
};

export type VtkVolumeSliceResponse =
  | {
      ok: true;
      data: ArrayBuffer;
      width: number;
      height: number;
      format: "rgba8";
      min?: number;
      max?: number;
    }
  | { ok: false; error: string };

export type VtkVolumeIsosurfaceRequest = {
  jobId: string;
  dims: [number, number, number];
  scalars: ArrayBuffer | ArrayBufferView | Buffer;
  iso: number;
  spacing?: [number, number, number];
  origin?: [number, number, number];
};

export type VtkVolumeIsosurfaceResponse =
  | {
      ok: true;
      positions: ArrayBuffer;
      indices: ArrayBuffer;
      normals?: ArrayBuffer;
      vertexCount: number;
      triCount: number;
    }
  | { ok: false; error: string };

export type VtkVolumeDistanceRequest = {
  jobId: string;
  dims: [number, number, number];
  positions: ArrayBuffer | ArrayBufferView | Buffer;
  indices: ArrayBuffer | ArrayBufferView | Buffer;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  signed?: boolean;
  windingNumber?: boolean;
};

export type VtkVolumeDistanceResponse =
  | {
      ok: true;
      scalars: ArrayBuffer;
      dims: [number, number, number];
    }
  | { ok: false; error: string };

export type VtkVolumeStreamlinesRequest = {
  jobId: string;
  dims: [number, number, number];
  vectors: ArrayBuffer | ArrayBufferView | Buffer;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  seeds: [number, number, number][];
  stepSize?: number;
  maxSteps?: number;
  maxLength?: number;
};

export type VtkVolumeStreamlinesResponse =
  | { ok: true; lines: number[][][] }
  | { ok: false; error: string };

type Pending = {
  resolve: (value: any) => void;
  reject: (error: any) => void;
  timeout: NodeJS.Timeout;
};

type BinaryPart = { name: string; bytes: number };
type PendingBinary = {
  jobId: string;
  meta: any;
  parts: BinaryPart[];
  totalBytes: number;
};

type WorkerVersionResult = {
  version: string;
  protocol: string;
};

function decodeFloat32(b64: string): number[] {
  const buf = Buffer.from(b64, "base64");
  const arr = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  return Array.from(arr);
}

function decodeUint32(b64: string): number[] {
  const buf = Buffer.from(b64, "base64");
  const arr = new Uint32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  return Array.from(arr);
}

function toBuffer(data: ArrayBuffer | ArrayBufferView | Buffer): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  return Buffer.from([]);
}

function bufferToArrayBuffer(buf: Buffer): ArrayBuffer {
  const out = new ArrayBuffer(buf.byteLength);
  Buffer.from(out).set(buf);
  return out;
}

const toWorkerError = (msg: any): PythonWorkerError => {
  const nested = msg?.error;
  if (nested && typeof nested === "object") {
    return {
      code: String((nested as any).code ?? msg?.code ?? "WORKER_ERROR"),
      message: String((nested as any).message ?? msg?.message ?? "Python worker error"),
      details: (nested as any).details ?? msg?.details ?? msg?.trace,
    };
  }
  return {
    code: String(msg?.code ?? "WORKER_ERROR"),
    message: String(msg?.message ?? msg?.error ?? "Python worker error"),
    details: msg?.details ?? msg?.trace,
  };
};

const workerErrorText = (msg: any, fallback: string): string => {
  const err = toWorkerError(msg);
  if (!err.message || err.message === "Python worker error") return fallback;
  return `${err.code}: ${err.message}`;
};

class PythonWorker {
  private proc: ChildProcessWithoutNullStreams;
  private pending = new Map<string, Pending>();
  private stderrTail = "";
  private logStderr = false;
  private envLogStderr = false;
  private stderrLastLog = 0;
  private stderrDropped = 0;
  private stderrLastLine = "";
  private stdoutBuffer = Buffer.alloc(0);
  private pendingBinary: PendingBinary | null = null;
  private readonly admission = new WorkerAdmissionQueue();
  private expectedStop = false;

  constructor(proc: ChildProcessWithoutNullStreams) {
    this.proc = proc;
    const envVerbose = String(process.env.MATH3D_CGAL_VERBOSE || "").toLowerCase();
    const envLog = String(process.env.MATH3D_CGAL_LOG_STDERR || "").toLowerCase();
    const truthy = (v: string) => ["1", "true", "yes", "on", "y"].includes(v);
    this.envLogStderr = truthy(envVerbose) || truthy(envLog);
    this.logStderr = this.envLogStderr;

    proc.stdout.on("data", (buf: Buffer) => {
      this.handleStdout(buf);
    });

    proc.stderr.on("data", (buf) => {
      const text = buf.toString();
      if (!text) return;
      this.stderrTail = (this.stderrTail + text).slice(-2000);
      if (!this.logStderr) return;

      const lines = text.split(/\r?\n/).filter(Boolean);
      if (!lines.length) return;
      this.stderrLastLine = lines[lines.length - 1];
      this.stderrDropped += lines.length;
      const now = Date.now();
      if (now - this.stderrLastLog < 1000) return;
      this.stderrLastLog = now;
      const dropped = this.stderrDropped;
      this.stderrDropped = 0;
      console.error(
        `[CGAL worker:stderr] ${dropped} lines (latest): ${this.stderrLastLine}`
      );
    });

    proc.on("exit", (code) => {
      const details = this.stderrTail.trim();
      const suffix = details ? `: ${details}` : "";
      const err = new Error(`Python worker exited with code ${code ?? "unknown"}${suffix}`);
      console.error("[CGAL worker] exit", { code, details });
      for (const [, p] of this.pending) {
        clearTimeout(p.timeout);
        p.reject(err);
      }
      this.pending.clear();
      this.admission.close(err);
    });
    proc.on("error", (error) => {
      for (const [, pending] of this.pending) { clearTimeout(pending.timeout); pending.reject(error); }
      this.pending.clear();
      this.admission.close(error);
    });
  }

  private resolveMessage(msg: any) {
    const jobId = msg?.jobId;
    if (!jobId) return;

    if (msg.type === "progress") {
      const phase = msg.phase ? ` ${msg.phase}` : "";
      const pct = typeof msg.pct === "number" ? ` ${msg.pct}%` : "";
      const detail = msg.msg ? ` - ${msg.msg}` : "";
      mainDebugLog(`[CGAL worker] ${jobId}${phase}${pct}${detail}`);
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

  private handleStdout(buf: Buffer) {
    if (!buf?.length) return;
    const chunk = Buffer.from(buf);
    this.stdoutBuffer = this.stdoutBuffer.length ? Buffer.concat([this.stdoutBuffer, chunk]) : chunk;

    while (true) {
      if (this.pendingBinary) {
        if (this.stdoutBuffer.length < this.pendingBinary.totalBytes) return;
        const payload = this.stdoutBuffer.subarray(0, this.pendingBinary.totalBytes);
        this.stdoutBuffer = this.stdoutBuffer.subarray(this.pendingBinary.totalBytes);

        const payloads: Record<string, Buffer> = {};
        let offset = 0;
        for (const part of this.pendingBinary.parts) {
          const next = offset + part.bytes;
          payloads[part.name] = payload.subarray(offset, next);
          offset = next;
        }

        const msg = { ...this.pendingBinary.meta, binaryPayloads: payloads };
        this.pendingBinary = null;
        this.resolveMessage(msg);
        continue;
      }

      const nl = this.stdoutBuffer.indexOf(10);
      if (nl < 0) return;
      const lineBuf = this.stdoutBuffer.subarray(0, nl);
      this.stdoutBuffer = this.stdoutBuffer.subarray(nl + 1);

      if (!lineBuf.length) continue;
      let msg: any;
      try {
        msg = JSON.parse(lineBuf.toString("utf8"));
      } catch {
        continue;
      }

      const binaryParts: BinaryPart[] = Array.isArray(msg?.binary)
        ? msg.binary
            .map((p: any) => ({
              name: String(p?.name ?? ""),
              bytes: Number(p?.bytes ?? 0),
            }))
            .filter((p: BinaryPart) => p.name && p.bytes > 0)
        : [];

      if (binaryParts.length && msg?.jobId) {
        const total = binaryParts.reduce((sum, p) => sum + p.bytes, 0);
        this.pendingBinary = { jobId: msg.jobId, meta: msg, parts: binaryParts, totalBytes: total };
        if (total === 0) {
          const msgWithPayloads = { ...msg, binaryPayloads: {} };
          this.pendingBinary = null;
          this.resolveMessage(msgWithPayloads);
        }
        continue;
      }

      this.resolveMessage(msg);
    }
  }

  private async request(job: any, timeoutMs = 120000, payloads?: Buffer[]): Promise<any> {
    const jobId: string = job.jobId;
    if (!jobId) throw new Error("Missing jobId for Python worker request");
    const line = JSON.stringify(job) + "\n";
    const bytes = Buffer.byteLength(line) + (payloads ?? []).reduce((total, payload) => total + payload.byteLength, 0);
    const deadlineAt = Date.now() + timeoutMs;
    const priority = ["ping", "version", "health", "mesh.preview"].includes(String(job.type)) ? "interactive" : "normal";
    let release: () => void;
    try {
      release = await this.admission.acquire(jobId, bytes, deadlineAt, priority);
    } catch (error) {
      recordPythonWorkerRuntimeEvent("admission-rejected", { jobId, bytes, reason: String((error as Error).message) }, undefined, this.admission.snapshot());
      throw error;
    }
    const startedAt = Date.now();
    recordPythonWorkerRuntimeEvent("job-start", { jobId, operation: job.type, bytes, priority }, undefined, this.admission.snapshot());
    try {
      return await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          this.pending.delete(jobId);
          const error = new Error(`Python worker timeout for jobId=${jobId}`);
          this.admission.close(error);
          reject(error);
          this.proc.kill();
        }, Math.max(1, deadlineAt - Date.now()));
        this.pending.set(jobId, { resolve, reject, timeout });
        try {
          this.proc.stdin.write(line);
          for (const payload of payloads ?? []) {
            if (payload?.length) this.proc.stdin.write(payload);
          }
        } catch (error) {
          clearTimeout(timeout);
          this.pending.delete(jobId);
          this.admission.close(error instanceof Error ? error : new Error(String(error)));
          reject(error);
          this.proc.kill();
        }
      });
    } finally {
      release();
      recordPythonWorkerRuntimeEvent("job-finish", { jobId, operation: job.type, elapsedMs: Date.now() - startedAt }, undefined, this.admission.snapshot());
    }
  }

  async ping(timeoutMs = 15000): Promise<{ ok: boolean; pong: boolean }> {
    const jobId = `ping-${Date.now()}`;
    const res = await this.request({ type: "ping", jobId }, timeoutMs);
    const pong = res?.type === "pong" || res?.pong === true;
    return { ok: pong, pong };
  }

  async version(timeoutMs = 15000): Promise<WorkerVersionResult> {
    const jobId = `version-${Date.now()}`;
    const res = await this.request({ type: "version", jobId }, timeoutMs);
    return {
      version: String(res?.version ?? "unknown"),
      protocol: String(res?.protocol ?? "legacy"),
    };
  }

  async health(timeoutMs = workerHealthTimeoutMs): Promise<{ ok: boolean; error?: string } | undefined> {
    const jobId = `health-${Date.now()}`;
    const res = await this.request({ type: "health", jobId }, timeoutMs);
    return res;
  }

  async meshCgal(req: CgalMeshRequest): Promise<CgalMeshResponse> {
    this.logStderr = this.envLogStderr || !!req.verbose;
    mainDebugLog("[CGAL worker] mesh request", {
      jobId: req.jobId,
      iso: req.iso,
      domain: req.domain,
      quality: req.quality,
      scalars: req.scalars,
      verbose: req.verbose,
      preflightSamples: req.preflightSamples,
      exprLength: req.f?.length ?? 0,
    });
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

    const t0 = Date.now();
    const res = await this.request(msg, 180000);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
      positions_b64_len: res?.positions_b64?.length,
      indices_b64_len: res?.indices_b64?.length,
    });

    if (!res || res.type !== "result") {
      throw new Error(workerErrorText(res, "Unknown CGAL worker response"));
    }

    const t2 = Date.now();
    const positions = Array.isArray(res.positions)
      ? res.positions
      : res.positions_b64
        ? decodeFloat32(res.positions_b64)
        : [];
    const indices = Array.isArray(res.indices)
      ? res.indices
      : res.indices_b64
        ? decodeUint32(res.indices_b64)
        : [];
    const t3 = Date.now();
    mainDebugLog("[CGAL worker] decode complete", {
      jobId: req.jobId,
      ms: t3 - t2,
      positions: positions.length,
      indices: indices.length,
    });

    if (!positions.length || !indices.length) {
      return { ok: false, error: "CGAL worker returned empty mesh" };
    }

    let scalars: { name: string; values: number[] }[] | undefined;
    if (res.scalar_b64) {
      scalars = [{ name: req.scalars?.[0] ?? "scalar", values: decodeFloat32(res.scalar_b64) }];
    }

    return {
      ok: true,
      positions,
      indices,
      scalars,
    };
  }

  async validateCgalMesh(req: CgalValidateMeshRequest): Promise<CgalValidateMeshResponse> {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "CGAL validation request missing buffers" };
    }

    const msg = {
      type: "mesh.validate",
      jobId: req.jobId,
      options: req.options ?? {},
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] validate response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      faceCount: res?.faceCount,
      warnings: Array.isArray(res?.warnings) ? res.warnings.length : 0,
    });

    if (!res || res.type !== "cgal_validate_result") {
      return { ok: false, error: workerErrorText(res, "Unknown CGAL validation response") };
    }

    return {
      ok: true,
      vertexCount: Number(res.vertexCount) || 0,
      faceCount: Number(res.faceCount) || 0,
      edgeCount: Number(res.edgeCount) || 0,
      componentCount: Number(res.componentCount) || 0,
      boundaryEdgeCount: Number(res.boundaryEdgeCount) || 0,
      nonManifoldEdgeCount: Number(res.nonManifoldEdgeCount) || 0,
      invalidFaceCount: Number(res.invalidFaceCount) || 0,
      degenerateFaceCount: Number(res.degenerateFaceCount) || 0,
      duplicateFaceCount: Number(res.duplicateFaceCount) || 0,
      watertight: res.watertight === true,
      manifold: res.manifold === true,
      oriented: res.oriented === true,
      selfIntersection: {
        checked: res.selfIntersection?.checked === true,
        suspectedPairs: Number(res.selfIntersection?.suspectedPairs) || 0,
        sampledFaces: Number(res.selfIntersection?.sampledFaces) || 0,
        truncated: res.selfIntersection?.truncated === true,
        complete: res.selfIntersection?.complete === true,
        method: typeof res.selfIntersection?.method === "string" ? res.selfIntersection.method : "legacy-sampled-validation",
      },
      diagnostics: Array.isArray(res.diagnostics) ? res.diagnostics.map(String) : [],
      warnings: Array.isArray(res.warnings) ? res.warnings.map(String) : [],
    };
  }

  async repairCgalMesh(req: CgalRepairMeshRequest): Promise<CgalRepairMeshResponse> {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "CGAL repair request missing buffers" };
    }

    const msg = {
      type: "mesh.repair",
      jobId: req.jobId,
      options: req.options ?? {},
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] repair response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
      repair: res?.repair,
    });

    if (!res || res.type !== "cgal_repair_result") {
      return { ok: false, error: workerErrorText(res, "Unknown CGAL repair response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "CGAL repair worker returned empty buffers" };
    }
    const normals = payloads?.normals;
    const repair = res.repair && typeof res.repair === "object" ? res.repair : {};

    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
      repair: {
        inputVertices: Number(repair.inputVertices) || 0,
        inputFaces: Number(repair.inputFaces) || 0,
        outputVertices: Number(repair.outputVertices) || 0,
        outputFaces: Number(repair.outputFaces) || 0,
        removedInvalidFaces: Number(repair.removedInvalidFaces) || 0,
        removedDegenerateFaces: Number(repair.removedDegenerateFaces) || 0,
        removedDuplicateFaces: Number(repair.removedDuplicateFaces) || 0,
        removedUnusedVertices: Number(repair.removedUnusedVertices) || 0,
        orientedComponents: Number(repair.orientedComponents) || 0,
        filledHoles: Number(repair.filledHoles) || 0,
        diagnostics: Array.isArray(repair.diagnostics) ? repair.diagnostics.map(String) : [],
        warnings: Array.isArray(repair.warnings) ? repair.warnings.map(String) : [],
      },
    };
  }

  async remeshCgalMesh(req: CgalRemeshMeshRequest): Promise<CgalRemeshMeshResponse> {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "CGAL remesh request missing buffers" };
    }

    const msg = {
      type: "mesh.remesh",
      jobId: req.jobId,
      options: req.options ?? {},
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] remesh response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
      remesh: res?.remesh,
    });

    if (!res || res.type !== "cgal_remesh_result") {
      return { ok: false, error: workerErrorText(res, "Unknown CGAL remesh response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "CGAL remesh worker returned empty buffers" };
    }
    const normals = payloads?.normals;
    const remesh = res.remesh && typeof res.remesh === "object" ? res.remesh : {};

    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
      remesh: {
        inputVertices: Number(remesh.inputVertices) || 0,
        inputFaces: Number(remesh.inputFaces) || 0,
        outputVertices: Number(remesh.outputVertices) || 0,
        outputFaces: Number(remesh.outputFaces) || 0,
        targetEdgeLength: Number(remesh.targetEdgeLength) || 0,
        iterations: Number(remesh.iterations) || 0,
        splitEdges: Number(remesh.splitEdges) || 0,
        smoothedVertices: Number(remesh.smoothedVertices) || 0,
        preservedVertices: Number(remesh.preservedVertices) || 0,
        diagnostics: Array.isArray(remesh.diagnostics) ? remesh.diagnostics.map(String) : [],
        warnings: Array.isArray(remesh.warnings) ? remesh.warnings.map(String) : [],
      },
    };
  }

  async booleanCgalMesh(req: CgalBooleanMeshRequest): Promise<CgalBooleanMeshResponse> {
    const positionsABuf = toBuffer(req.positionsA);
    const indicesABuf = toBuffer(req.indicesA);
    const positionsBBuf = toBuffer(req.positionsB);
    const indicesBBuf = toBuffer(req.indicesB);
    if (!positionsABuf.length || !indicesABuf.length || !positionsBBuf.length || !indicesBBuf.length) {
      return { ok: false, error: "CGAL boolean request missing buffers" };
    }

    const msg = {
      type: "mesh.cgal_boolean",
      jobId: req.jobId,
      operation: req.operation,
      options: req.options ?? {},
      binary: [
        { name: "positionsA", bytes: positionsABuf.length },
        { name: "indicesA", bytes: indicesABuf.length },
        { name: "positionsB", bytes: positionsBBuf.length },
        { name: "indicesB", bytes: indicesBBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsABuf, indicesABuf, positionsBBuf, indicesBBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] boolean response received", {
      jobId: req.jobId,
      type: res?.type,
      operation: req.operation,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
      boolean: res?.boolean,
    });

    if (!res || res.type !== "cgal_boolean_result") {
      return { ok: false, error: workerErrorText(res, "Unknown CGAL boolean response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "CGAL boolean worker returned empty buffers" };
    }
    const normals = payloads?.normals;
    const boolean = res.boolean && typeof res.boolean === "object" ? res.boolean : {};

    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
      boolean: {
        operation: req.operation,
        kernel: boolean.kernel === "native-cgal" ? "native-cgal" : "vtk-validated",
        inputAFaces: Number(boolean.inputAFaces) || Math.floor(indicesABuf.byteLength / 12),
        inputBFaces: Number(boolean.inputBFaces) || Math.floor(indicesBBuf.byteLength / 12),
        outputFaces: Number(boolean.outputFaces) || Math.floor(idx.byteLength / 12),
        diagnostics: Array.isArray(boolean.diagnostics) ? boolean.diagnostics.map(String) : [],
        warnings: Array.isArray(boolean.warnings) ? boolean.warnings.map(String) : [],
      },
    };
  }

  async geodesicHeat(req: GeodesicHeatRequest): Promise<GeodesicHeatResponse> {
    mainDebugLog("[CGAL worker] geodesic heat request", {
      jobId: req.jobId,
      faces: req.mesh?.F?.length ?? 0,
      vertices: req.mesh?.V?.length ?? 0,
      options: req.options,
    });

    const msg = {
      type: "geodesic.heat",
      jobId: req.jobId,
      mesh: req.mesh,
      source: req.source,
      target: req.target,
      options: req.options ?? {},
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] geodesic heat response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      points: res?.polyline?.length ?? 0,
      hasPhi: !!res?.phi_vertex,
    });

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

  async geodesicSurfacePath(req: GeodesicSurfacePathRequest): Promise<GeodesicSurfacePathResponse> {
    mainDebugLog("[CGAL worker] surface shortest-path request", {
      jobId: req.jobId,
      faces: req.mesh?.F?.length ?? 0,
      vertices: req.mesh?.V?.length ?? 0,
      sources: req.sources?.length ?? 0,
    });

    const res = await this.request(
      {
        type: "geodesic.surface_path",
        jobId: req.jobId,
        mesh: req.mesh,
        sources: req.sources,
        target: req.target,
      },
      180000
    );

    if (!res || res.ok === false) {
      return {
        ok: false,
        error: workerErrorText(res, "Unknown CGAL surface shortest-path response"),
        disconnected: res?.disconnected === true,
      };
    }
    if (!Array.isArray(res.polyline) || res.polyline.length < 2) {
      return { ok: false, error: "CGAL surface shortest path returned an empty polyline" };
    }

    return {
      ok: true,
      method: "cgal-surface-shortest-path",
      polyline: res.polyline,
      length: Number(res.length),
      sourceIndex: Number(res.sourceIndex),
      source: res.source,
      target: res.target,
    };
  }

  async vtkMesh(op: VtkMeshOp, req: VtkMeshRequest): Promise<VtkMeshResponse> {
    const positionsBuf = toBuffer(req.positions);
    const indicesBuf = toBuffer(req.indices);
    if (!positionsBuf.length || !indicesBuf.length) {
      return { ok: false, error: "VTK mesh request missing buffers" };
    }

    const msg = {
      type: "mesh.transform",
      jobId: req.jobId,
      op,
      options: req.options ?? {},
      binary: [
        { name: "positions", bytes: positionsBuf.length },
        { name: "indices", bytes: indicesBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk response received", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
    });

    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK worker response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK worker returned empty buffers" };
    }

    const normals = payloads?.normals;
    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkPreviewImplicit(req: VtkPreviewRequest): Promise<VtkMeshResponse> {
    if (workerFailureInjectionMode === "worker-success") {
      const positions = new Float32Array([
        -0.5, -0.5, 0,
         0.5, -0.5, 0,
         0.0,  0.5, 0,
      ]);
      const indices = new Uint32Array([0, 1, 2]);
      return {
        ok: true,
        positions: positions.buffer,
        indices: indices.buffer,
        vertexCount: 3,
        triCount: 1,
      };
    }

    if (workerFailureInjectionMode === "worker-invalid-expression") {
      return {
        ok: false,
        error: "Invalid expression near '*' token (injected invalid-expression mode).",
      };
    }

    if (workerFailureInjectionMode === "worker-missing") {
      return {
        ok: false,
        error: "Python worker entrypoint not found (injected worker-missing mode).",
      };
    }

    if (workerFailureInjectionMode === "worker-timeout") {
      await new Promise<void>((resolve) => setTimeout(resolve, 80));
      throw new Error(
        `Python worker timeout for jobId=${req.jobId} (injected worker-timeout mode)`
      );
    }

    if (workerFailureInjectionMode === "worker-malformed-error") {
      const malformed = {
        type: "error",
        error: {
          details: {
            shape: "malformed-error-payload",
            injected: true,
          },
        },
      };
      return {
        ok: false,
        error: workerErrorText(malformed, "Malformed worker error payload (injected)."),
      };
    }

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

    const t0 = Date.now();
    const res = await this.request(msg, 180000);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk preview response", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
    });

    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK preview response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK preview returned empty buffers" };
    }

    const normals = payloads?.normals;
    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkBoolean(req: VtkBooleanRequest): Promise<VtkMeshResponse> {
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
      options: req.options ?? {},
      binary: [
        { name: "positionsA", bytes: positionsABuf.length },
        { name: "indicesA", bytes: indicesABuf.length },
        { name: "positionsB", bytes: positionsBBuf.length },
        { name: "indicesB", bytes: indicesBBuf.length },
      ],
    };

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsABuf, indicesABuf, positionsBBuf, indicesBBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk boolean response", {
      jobId: req.jobId,
      type: res?.type,
      operation: req.operation,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
    });

    if (!res || res.type !== "vtk_result") {
      return { ok: false, error: workerErrorText(res, "Unknown VTK boolean response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK boolean returned empty buffers" };
    }
    const normals = payloads?.normals;
    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkVolumeSlice(req: VtkVolumeSliceRequest): Promise<VtkVolumeSliceResponse> {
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

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [scalarsBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk volume slice response", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      width: res?.width,
      height: res?.height,
    });

    if (!res || res.type !== "volume_slice_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume slice response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const data = payloads?.data;
    if (!data) {
      return { ok: false, error: "VTK volume slice returned empty buffer" };
    }

    return {
      ok: true,
      data: bufferToArrayBuffer(data),
      width: Number(res.width) || 0,
      height: Number(res.height) || 0,
      format: "rgba8",
      min: typeof res.min === "number" ? res.min : undefined,
      max: typeof res.max === "number" ? res.max : undefined,
    };
  }

  async vtkVolumeIsosurface(req: VtkVolumeIsosurfaceRequest): Promise<VtkVolumeIsosurfaceResponse> {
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

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [scalarsBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk volume isosurface response", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      vertexCount: res?.vertexCount,
      triCount: res?.triCount,
    });

    if (!res || res.type !== "volume_isosurface_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume isosurface response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const pos = payloads?.positions;
    const idx = payloads?.indices;
    if (!pos || !idx) {
      return { ok: false, error: "VTK volume isosurface returned empty buffers" };
    }

    const normals = payloads?.normals;
    return {
      ok: true,
      positions: bufferToArrayBuffer(pos),
      indices: bufferToArrayBuffer(idx),
      normals: normals ? bufferToArrayBuffer(normals) : undefined,
      vertexCount: Number(res.vertexCount) || Math.floor(pos.byteLength / 12),
      triCount: Number(res.triCount) || Math.floor(idx.byteLength / 12),
    };
  }

  async vtkVolumeDistance(req: VtkVolumeDistanceRequest): Promise<VtkVolumeDistanceResponse> {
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

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [positionsBuf, indicesBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk volume distance response", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
    });

    if (!res || res.type !== "volume_distance_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK volume distance response") };
    }

    const payloads = res.binaryPayloads as Record<string, Buffer> | undefined;
    const scalars = payloads?.scalars;
    if (!scalars) {
      return { ok: false, error: "VTK volume distance returned empty buffer" };
    }

    return {
      ok: true,
      scalars: bufferToArrayBuffer(scalars),
      dims: Array.isArray(res.dims) && res.dims.length === 3 ? res.dims : req.dims,
    };
  }

  async vtkVolumeStreamlines(req: VtkVolumeStreamlinesRequest): Promise<VtkVolumeStreamlinesResponse> {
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

    const t0 = Date.now();
    const res = await this.request(msg, 180000, [vectorsBuf]);
    const t1 = Date.now();
    mainDebugLog("[CGAL worker] vtk streamlines response", {
      jobId: req.jobId,
      type: res?.type,
      ms: t1 - t0,
      lines: Array.isArray(res?.lines) ? res.lines.length : 0,
    });

    if (!res || res.type !== "volume_streamlines_result" || res.ok === false) {
      return { ok: false, error: workerErrorText(res, "Unknown VTK streamlines response") };
    }

    if (!Array.isArray(res.lines)) {
      return { ok: false, error: "VTK streamlines returned empty data" };
    }

    return { ok: true, lines: res.lines };
  }

  kill() {
    this.expectedStop = true;
    this.proc.kill();
  }

  isExpectedStop() { return this.expectedStop; }
}

let singleton: PythonWorker | null = null;
let spawnPromise: Promise<PythonWorker> | null = null;
let lastLaunchConfig: WorkerLaunchConfig | null = null;
const restartBudget = new WorkerRestartBudget();

type WorkerResolutionMode = "auto" | "python" | "exe";
type WorkerFailureInjectionMode =
  | "none"
  | "worker-success"
  | "worker-invalid-expression"
  | "worker-missing"
  | "worker-timeout"
  | "worker-malformed-error";
type WorkerLaunchConfig = {
  backend: PythonWorkerBackend;
  command: string;
  args: string[];
  mode: WorkerResolutionMode;
  modeSource: string;
  packaged: boolean;
  pythonExe?: string;
  scriptPath?: string;
  exePath?: string;
};

const truthy = (value: string | undefined): boolean =>
  ["1", "true", "yes", "on", "y"].includes(String(value || "").toLowerCase());

function resolveTimeoutMs(envName: string, fallbackMs: number, minMs: number, maxMs: number): number {
  const raw = Number(process.env[envName]);
  if (!Number.isFinite(raw)) return fallbackMs;
  return Math.max(minMs, Math.min(maxMs, Math.floor(raw)));
}

const workerHealthTimeoutMs = resolveTimeoutMs("MATH3D_WORKER_HEALTH_TIMEOUT_MS", 15000, 1000, 300000);
const workerStartupHealthTimeoutMs = resolveTimeoutMs(
  "MATH3D_WORKER_STARTUP_HEALTH_TIMEOUT_MS",
  45000,
  1000,
  300000
);

type PythonCommand = {
  command: string;
  args: string[];
  pythonExe: string;
};

function resolveWorkerFailureInjectionMode(): WorkerFailureInjectionMode {
  const direct = (process.env.MATH3D_WORKER_FAILURE_INJECTION || "").trim();
  const legacy = (process.env.MATH3D_WORKER_FAILURE_MODE || "").trim();
  const raw = (direct || legacy || "none").toLowerCase();

  if (raw === "none" || raw === "off" || raw === "disabled") return "none";
  if (raw === "worker-success" || raw === "success") return "worker-success";
  if (raw === "worker-invalid-expression" || raw === "invalid-expression") {
    return "worker-invalid-expression";
  }
  if (raw === "worker-missing" || raw === "missing") return "worker-missing";
  if (raw === "worker-timeout" || raw === "timeout") return "worker-timeout";
  if (raw === "worker-malformed-error" || raw === "malformed-error" || raw === "malformed") {
    return "worker-malformed-error";
  }

  console.warn("[python-worker] invalid failure injection mode, using none", { value: raw });
  return "none";
}

const workerFailureInjectionMode = resolveWorkerFailureInjectionMode();
if (workerFailureInjectionMode !== "none") {
  console.warn("[python-worker] failure injection enabled", {
    mode: workerFailureInjectionMode,
  });
}

function isWindowsStorePythonAlias(candidate: string): boolean {
  if (process.platform !== "win32") return false;
  const normalized = path.normalize(candidate).toLowerCase();
  return (
    normalized.endsWith(path.normalize("\\Microsoft\\WindowsApps\\python.exe").toLowerCase()) ||
    normalized.endsWith(path.normalize("\\Microsoft\\WindowsApps\\python3.exe").toLowerCase())
  );
}

function pathEntries(): string[] {
  return String(process.env.PATH || "")
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function findExecutablesOnPath(names: string[]): string[] {
  const candidates: string[] = [];
  for (const dir of pathEntries()) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) candidates.push(candidate);
    }
  }
  return dedupePaths(candidates);
}

function resolvePythonCommand(): PythonCommand {
  const env = process.env.MATH3D_PYTHON;
  if (env && env.trim().length) {
    const command = env.trim();
    return { command, args: [], pythonExe: command };
  }

  if (!app.isPackaged) {
    const executable = process.platform === "win32" ? path.join("Scripts", "python.exe") : path.join("bin", "python");
    const localEnvironments = [
      path.resolve(process.cwd(), ".venv-worker", executable),
      path.resolve(app.getAppPath(), ".venv-worker", executable),
    ];
    const localPython = localEnvironments.find((candidate) => fs.existsSync(candidate));
    if (localPython) return { command: localPython, args: [], pythonExe: localPython };
  }

  if (process.platform === "win32") {
    const pythonCandidates = findExecutablesOnPath(["python.exe", "python3.exe"]);
    const python = pythonCandidates.find((candidate) => !isWindowsStorePythonAlias(candidate));
    if (python) {
      return { command: python, args: [], pythonExe: python };
    }

    const pyLauncher = findExecutablesOnPath(["py.exe"])[0];
    if (pyLauncher) {
      return { command: pyLauncher, args: ["-3"], pythonExe: `${pyLauncher} -3` };
    }

    const ignoredAliases = pythonCandidates.filter(isWindowsStorePythonAlias);
    const ignored = ignoredAliases.length ? ` Ignored Windows Store alias: ${ignoredAliases.join(", ")}.` : "";
    throw new Error(
      [
        "No usable Python interpreter found for the Python worker.",
        "Install Python 3.11+, set MATH3D_PYTHON to a real python.exe,",
        "or run npm run build:python-worker and use MATH3D_WORKER_MODE=exe.",
        ignored,
      ].join(" ")
    );
  }

  return { command: "python3", args: [], pythonExe: "python3" };
}

function dedupePaths(candidates: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of candidates) {
    const key = path.normalize(item).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function resolveWorkerMode(): { mode: WorkerResolutionMode; source: string } {
  const direct = (process.env.MATH3D_WORKER_MODE || "").trim();
  const legacy = (process.env.MATH3D_PYTHON_WORKER_MODE || "").trim();
  const raw = (direct || legacy || "auto").toLowerCase();
  const source = direct
    ? "MATH3D_WORKER_MODE"
    : legacy
      ? "MATH3D_PYTHON_WORKER_MODE"
      : "default:auto";
  if (raw === "python" || raw === "exe" || raw === "auto") {
    return { mode: raw, source };
  }
  console.warn("[python-worker] invalid worker mode, using auto", { source, value: raw });
  return { mode: "auto", source };
}

function resolveWorkerScriptCandidates(): string[] {
  const fromEnv = (process.env.MATH3D_WORKER_SCRIPT || "").trim();
  const unpackedBase = process.resourcesPath
    ? path.join(process.resourcesPath, "app.asar.unpacked")
    : null;
  const candidates = [
    ...(fromEnv ? [path.resolve(fromEnv)] : []),
    path.join(process.cwd(), "python", "worker", "main.py"),
    path.join(process.cwd(), "dist", "python", "worker", "main.py"),
    path.join(__dirname, "..", "..", "..", "python", "worker", "main.py"),
    path.join(__dirname, "..", "..", "..", "..", "python", "worker", "main.py"),
    ...(unpackedBase ? [path.join(unpackedBase, "python", "worker", "main.py")] : []),
    ...(process.resourcesPath ? [path.join(process.resourcesPath, "python", "worker", "main.py")] : []),
  ];
  return dedupePaths(candidates);
}

function resolveBundledWorkerExeCandidates(): string[] {
  const fromEnv = (process.env.MATH3D_WORKER_EXE || "").trim();
  const workerExeNames = process.platform === "win32" ? ["worker.exe"] : ["worker", "worker.exe"];
  const candidates = [
    ...(fromEnv ? [path.resolve(fromEnv)] : []),
    ...(process.resourcesPath
      ? workerExeNames.flatMap((name) => [
          path.join(process.resourcesPath, "python-worker", name),
          path.join(process.resourcesPath, "app.asar.unpacked", "python-worker", name),
        ])
      : []),
    ...workerExeNames.flatMap((name) => [
      path.join(path.dirname(process.execPath), "resources", "python-worker", name),
      path.join(process.cwd(), "build", "python-worker-dist", "worker", name),
    ]),
  ];
  return dedupePaths(candidates);
}

function firstExistingPath(candidates: string[]): string | null {
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function workerNotFoundError(kind: string, detail: string, candidates: string[]): Error {
  return new Error(
    [
      `${kind} not found.`,
      detail,
      `candidates: ${candidates.join(" | ")}`,
    ].join(" ")
  );
}

function resolvePythonScriptLaunch(mode: WorkerResolutionMode, source: string): WorkerLaunchConfig {
  const python = resolvePythonCommand();
  const candidates = resolveWorkerScriptCandidates();
  const scriptPath = firstExistingPath(candidates);
  if (!scriptPath) {
    throw workerNotFoundError(
      "Python worker entrypoint",
      `python: ${python.pythonExe}. Set MATH3D_PYTHON to override Python or MATH3D_WORKER_SCRIPT to override the script path.`,
      candidates
    );
  }
  return {
    backend: "python-script",
    command: python.command,
    args: [...python.args, scriptPath],
    pythonExe: python.pythonExe,
    scriptPath,
    mode,
    modeSource: source,
    packaged: app.isPackaged,
  };
}

function resolveBundledExeLaunch(mode: WorkerResolutionMode, source: string): WorkerLaunchConfig {
  const candidates = resolveBundledWorkerExeCandidates();
  const exePath = firstExistingPath(candidates);
  if (!exePath) {
    throw workerNotFoundError(
      "Bundled worker executable",
      "Expected packaged worker at resources/python-worker/worker.exe. Set MATH3D_WORKER_EXE to override.",
      candidates
    );
  }
  return {
    backend: "bundled-exe",
    command: exePath,
    args: [],
    exePath,
    mode,
    modeSource: source,
    packaged: app.isPackaged,
  };
}

function resolveWorkerLaunch(): WorkerLaunchConfig {
  const { mode, source } = resolveWorkerMode();
  const packaged = app.isPackaged;
  const allowPackagedPythonFallback = truthy(process.env.MATH3D_WORKER_ALLOW_PYTHON_FALLBACK);
  const attempts: Array<() => WorkerLaunchConfig> = [];

  if (mode === "python") {
    attempts.push(() => resolvePythonScriptLaunch(mode, source));
  } else if (mode === "exe") {
    attempts.push(() => resolveBundledExeLaunch(mode, source));
  } else if (packaged) {
    attempts.push(() => resolveBundledExeLaunch(mode, source));
    if (allowPackagedPythonFallback) {
      attempts.push(() => resolvePythonScriptLaunch(mode, `${source}+packaged-python-fallback`));
    }
  } else {
    attempts.push(() => resolveBundledExeLaunch(mode, `${source}+local-exe-fallback`));
    attempts.push(() => resolvePythonScriptLaunch(mode, source));
  }

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      return attempt();
    } catch (err: any) {
      errors.push(String(err?.message ?? err));
    }
  }

  throw new Error(
    [
      "Unable to resolve python worker launch backend.",
      `mode=${mode}`,
      `packaged=${packaged}`,
      `allowPackagedPythonFallback=${allowPackagedPythonFallback}`,
      `errors=${errors.join(" || ")}`,
    ].join(" ")
  );
}

function logWorkerLaunch(config: WorkerLaunchConfig): void {
  mainDebugLog("[python-worker] using backend", {
    backend: config.backend,
    command: config.command,
    args: config.args,
    mode: config.mode,
    modeSource: config.modeSource,
    packaged: config.packaged,
    resourcesPath: process.resourcesPath,
  });
}

function launchStatusFields(config: WorkerLaunchConfig) {
  return {
    backend: config.backend,
    command: config.command,
    args: config.args,
    pythonExe: config.pythonExe,
    scriptPath: config.scriptPath,
    exePath: config.exePath,
  };
}

export async function getPythonWorker(): Promise<PythonWorker> {
  if (singleton) return singleton;
  if (spawnPromise) return spawnPromise;
  if (!restartBudget.canStart()) {
    const policy = restartBudget.snapshot();
    recordPythonWorkerRuntimeEvent("restart-blocked", { retryAfter: policy.retryAfter }, policy);
    throw new Error(`Python worker restart budget exhausted; retry after ${new Date(policy.retryAfter!).toISOString()}.`);
  }

  spawnPromise = (async () => {
    const launch = resolveWorkerLaunch();
    logWorkerLaunch(launch);
    lastLaunchConfig = launch;

    const proc = spawn(launch.command, launch.args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

    const worker = new PythonWorker(proc);
    let failureRecorded = false;
    const recordUnexpectedFailure = (event: "worker-exit" | "startup-rejected", detail: string) => {
      if (failureRecorded) return;
      failureRecorded = true;
      restartBudget.recordFailure();
      recordPythonWorkerRuntimeEvent(event, { detail, backend: launch.backend }, restartBudget.snapshot());
    };
    proc.on("exit", () => {
      if (singleton === worker) singleton = null;
      if (!worker.isExpectedStop()) recordUnexpectedFailure("worker-exit", "Python worker process exited unexpectedly.");
    });
    proc.on("error", () => {
      if (singleton === worker) singleton = null;
      if (!worker.isExpectedStop()) recordUnexpectedFailure("worker-exit", "Python worker process failed.");
    });

    try {
      const ping = await worker.ping(workerStartupHealthTimeoutMs);
      if (!ping.ok) {
        throw new Error(`Python worker ping failed (${launch.backend})`);
      }
      const version = await worker.version(workerStartupHealthTimeoutMs);
      if (version.protocol !== "2026-03-15") throw new Error(`Unsupported Python worker protocol ${version.protocol}.`);
      const health = await worker.health(workerStartupHealthTimeoutMs);
      if (!health?.ok) throw new Error(`Python worker state check failed: ${health?.error ?? "unknown error"}.`);
      recordPythonWorkerSuccess({ backend: launch.backend, command: launch.command, args: launch.args,
        version: version.version, protocol: version.protocol });
    } catch (err) {
      recordUnexpectedFailure("startup-rejected", String((err as Error)?.message ?? err));
      worker.kill();
      throw err;
    }

    singleton = worker;
    return worker;
  })();

  try {
    return await spawnPromise;
  } finally {
    spawnPromise = null;
  }
}

export function stopPythonWorker() {
  if (singleton) {
    try {
      singleton.kill();
    } finally {
      singleton = null;
    }
  }
}

export async function runPythonWorkerStartupCheck(): Promise<PythonWorkerStartupStatus> {
  let resolvedLaunch: WorkerLaunchConfig;
  try {
    resolvedLaunch = resolveWorkerLaunch();
  } catch (error: any) {
    return {
      ok: false,
      error: {
        code: "WORKER_RESOLUTION_FAILED",
        message: String(error?.message ?? error),
      },
    };
  }

  try {
    const worker = await getPythonWorker();
    const ping = await worker.ping(workerStartupHealthTimeoutMs);
    if (!ping.ok) {
      return {
        ok: false,
        ...launchStatusFields(lastLaunchConfig || resolvedLaunch),
        error: {
          code: "PING_FAILED",
          message: "Python worker ping failed during startup check.",
        },
      };
    }
    const version = await worker.version(workerStartupHealthTimeoutMs);
    const launch = lastLaunchConfig || resolvedLaunch;
    return {
      ok: true,
      ...launchStatusFields(launch),
      version: version.version,
      protocol: version.protocol,
    };
  } catch (error: any) {
    return {
      ok: false,
      ...launchStatusFields(lastLaunchConfig || resolvedLaunch),
      error: {
        code: "WORKER_STARTUP_FAILED",
        message: String(error?.message ?? error),
      },
    };
  }
}
