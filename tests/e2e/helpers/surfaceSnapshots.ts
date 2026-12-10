import type { Page } from "@playwright/test";

export const SURFACE_WORKSPACE_KEY = "math3d.surfaceAnalysis.workspace.v1";
export type SavedSurfaceFixture = { id: string; kind: string; snapshot: string;
  snapshotArtifact?: { id: string; byteLength: number }; [key: string]: unknown };

/** Independently inspect durable bytes rather than relying on a hydrated renderer cache. */
export async function readSurfaceSnapshotFixtures(page: Page): Promise<SavedSurfaceFixture[]> {
  return page.evaluate(async key => {
    const references = JSON.parse(localStorage.getItem(key)!).savedResults;
    const snapshots: SavedSurfaceFixture[] = [];
    for (const reference of references) {
      if (typeof reference.snapshot === "string") { snapshots.push(reference); continue; }
      if (!reference.snapshotArtifact) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("math3d.surface-snapshot-artifacts.v1", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const bytes = await new Promise<Uint8Array>((resolve, reject) => {
          const transaction = db.transaction("snapshots", "readonly");
          const request = transaction.objectStore("snapshots").get(reference.snapshotArtifact.id);
          transaction.oncomplete = () => request.result?.bytes ? resolve(request.result.bytes) : reject(Error("Missing snapshot fixture artifact"));
          transaction.onabort = () => reject(transaction.error);
        });
        snapshots.push({ ...reference, snapshot: new TextDecoder("utf-8", { fatal: true }).decode(bytes) });
      } finally { db.close(); }
    }
    return snapshots;
  }, SURFACE_WORKSPACE_KEY);
}
