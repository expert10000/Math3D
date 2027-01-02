import { parseMath3DProject, serializeMath3DProject, type Math3DProject } from "@math3d/core";

type Reply = { ok: true; project: string; documents: number; analyses: number; withheld: number } |
  { ok: false; error: string };

export function runAffectedProjectRefresh(project: Math3DProject, documentId: string, signal: AbortSignal) {
  return new Promise<{ project: Math3DProject; documents: number; analyses: number; withheld: number }>((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Project recomputation cancelled.", "AbortError")); return; }
    const payload = serializeMath3DProject(project);
    const worker = new Worker(new URL("../workers/projectAffectedRefreshWorker.ts", import.meta.url), { type: "module" });
    const cancel = () => {
      clean();
      reject(new DOMException("Project recomputation cancelled.", "AbortError"));
    };
    const clean = () => {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      clean();
      if (!data.ok) { reject(Error(data.error)); return; }
      try { resolve({ ...data, project: parseMath3DProject(data.project) }); }
      catch (error) { reject(error); }
    };
    worker.onerror = (error) => { clean(); reject(Error(error.message || "Project recomputation worker failed.")); };
    worker.onmessageerror = () => { clean(); reject(Error("Project recomputation worker reply was unreadable.")); };
    signal.addEventListener("abort", cancel, { once: true });
    try { worker.postMessage({ project: payload, documentId }); }
    catch (error) { clean(); reject(error); }
  });
}
