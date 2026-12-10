import { sha256Checksum } from "@math3d/core";
import type { SavedSurfaceResultReference } from "./persistence";
import { readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { isSurfaceSnapshotArtifact, MAX_SURFACE_ARTIFACT_BYTES, type SurfaceSnapshotArtifact } from "./surfaceSnapshotArtifactTypes";

export const SURFACE_SNAPSHOT_DATABASE = "math3d.surface-snapshot-artifacts.v1";
export const SURFACE_SNAPSHOT_STORE = "snapshots";
export interface SurfaceSnapshotArtifactStore {
  put(serialized: string): Promise<SurfaceSnapshotArtifact>;
  load(artifact: SurfaceSnapshotArtifact): Promise<string>;
}

async function hash(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return sha256Checksum(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return `sha256:${Array.from(digest, value => value.toString(16).padStart(2, "0")).join("")}`;
}

export async function surfaceSnapshotArtifactBytes(serialized: string): Promise<{ artifact: SurfaceSnapshotArtifact; bytes: Uint8Array }> {
  if (!serialized || serialized.length > MAX_SURFACE_ARTIFACT_BYTES) throw new Error("Surface snapshot exceeds the 64 MiB artifact limit.");
  const bytes = new TextEncoder().encode(serialized);
  if (bytes.byteLength > MAX_SURFACE_ARTIFACT_BYTES) throw new Error("Surface snapshot exceeds the 64 MiB artifact limit.");
  return { artifact: { version: 1, id: await hash(bytes), byteLength: bytes.byteLength, encoding: "math3d.surface-snapshot-json.v1" }, bytes };
}

export async function verifySurfaceSnapshotArtifact(bytes: unknown, artifact: SurfaceSnapshotArtifact): Promise<string> {
  if (!isSurfaceSnapshotArtifact(artifact) || !(bytes instanceof Uint8Array) || bytes.byteLength !== artifact.byteLength ||
      await hash(bytes) !== artifact.id) throw new Error("Saved Surface artifact is missing or corrupted. Import a portable backup to recover it.");
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Dedicated immutable sidecars follow the Project-resource IDB pattern, outside localStorage's JSON quota. */
export class IndexedDBSurfaceSnapshotArtifacts implements SurfaceSnapshotArtifactStore {
  private readonly factory: IDBFactory | undefined;
  constructor(factory: IDBFactory | undefined = globalThis.indexedDB) { this.factory = factory; }
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!this.factory) { reject(new Error("Surface artifact storage is unavailable in this environment.")); return; }
      let blocked = false;
      const request = this.factory.open(SURFACE_SNAPSHOT_DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(SURFACE_SNAPSHOT_STORE, { keyPath: "id" });
      request.onblocked = () => { blocked = true; reject(new Error("Surface artifact storage is blocked by another window. Close the other window and retry.")); };
      request.onerror = () => reject(request.error ?? new Error("Surface artifact storage could not be opened."));
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) { db.close(); return; }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }
  async put(serialized: string): Promise<SurfaceSnapshotArtifact> {
    const { artifact, bytes } = await surfaceSnapshotArtifactBytes(serialized);
    const db = await this.open();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(SURFACE_SNAPSHOT_STORE, "readwrite", { durability: "strict" });
        // Same hash means the same bytes. Retrying an import also repairs a damaged record.
        const request = transaction.objectStore(SURFACE_SNAPSHOT_STORE).put({ ...artifact, bytes });
        let written = false;
        request.onsuccess = () => { written = true; };
        transaction.oncomplete = () => written ? resolve() : reject(new Error("Surface artifact write did not complete."));
        transaction.onabort = () => reject(transaction.error ?? new Error("Surface artifact write was aborted."));
        transaction.onerror = () => { /* onabort reports the durable transaction outcome */ };
      });
      return artifact;
    } finally { db.close(); }
  }
  async load(artifact: SurfaceSnapshotArtifact): Promise<string> {
    if (!isSurfaceSnapshotArtifact(artifact)) throw new Error("Invalid saved Surface artifact descriptor.");
    const db = await this.open();
    let record: { bytes?: Uint8Array } | undefined;
    try {
      record = await new Promise((resolve, reject) => {
        const transaction = db.transaction(SURFACE_SNAPSHOT_STORE, "readonly");
        const request = transaction.objectStore(SURFACE_SNAPSHOT_STORE).get(artifact.id);
        let read = false, value: any;
        request.onsuccess = () => { read = true; value = request.result; };
        transaction.oncomplete = () => read ? resolve(value) : reject(new Error("Surface artifact read did not complete."));
        transaction.onabort = () => reject(transaction.error ?? new Error("Surface artifact read was aborted."));
        transaction.onerror = () => {};
      });
    } finally { db.close(); }
    return verifySurfaceSnapshotArtifact(record?.bytes, artifact);
  }
}

/** Bytes commit first. A failed metadata link never overwrites the previous content-addressed artifact. */
export async function persistSurfaceSnapshotArtifact(reference: SavedSurfaceResultReference, store: SurfaceSnapshotArtifactStore,
  commit: (stored: SavedSurfaceResultReference) => void | Promise<void>): Promise<SavedSurfaceResultReference> {
  const recovered = readSavedSurfaceSnapshot(reference, MAX_SURFACE_ARTIFACT_BYTES);
  if (!reference.snapshot || !recovered.snapshot) throw new Error(recovered.error ?? "Cannot save an invalid Surface snapshot artifact.");
  const snapshotArtifact = await store.put(reference.snapshot);
  if (!isSurfaceSnapshotArtifact(snapshotArtifact)) throw new Error("Artifact storage returned an invalid Surface descriptor.");
  const stored = { ...reference, snapshot: undefined, snapshotArtifact };
  await commit(stored);
  return stored;
}

export async function loadSurfaceSnapshotReference(reference: SavedSurfaceResultReference, store: SurfaceSnapshotArtifactStore): Promise<SavedSurfaceResultReference> {
  const loaded = reference.snapshotArtifact ? { ...reference, snapshot: await store.load(reference.snapshotArtifact) } : reference;
  const recovered = readSavedSurfaceSnapshot(loaded);
  if (!recovered.snapshot) throw new Error(recovered.error ?? "This Surface reference has no saved numerical snapshot.");
  return loaded;
}

/** Imports retain distinct content, deduplicate identical content, and never replace an occupied unrelated ID. */
export function planSurfaceSnapshotImport(references: readonly SavedSurfaceResultReference[], candidate: SavedSurfaceResultReference,
  serialized: string): { reference: SavedSurfaceResultReference; alreadyPresent: boolean } {
  if (!isSurfaceSnapshotArtifact(candidate.snapshotArtifact)) throw new Error("Imported Surface snapshot has no durable artifact.");
  const existing = references.find(reference => (reference.snapshotArtifact?.id === candidate.snapshotArtifact!.id || reference.snapshot === serialized) &&
    readSavedSurfaceSnapshot({ ...reference, snapshot: serialized }, MAX_SURFACE_ARTIFACT_BYTES).snapshot);
  if (existing) return { reference: { ...existing, snapshot: undefined, snapshotArtifact: candidate.snapshotArtifact }, alreadyPresent: true };
  const base = `import:${candidate.snapshotArtifact.id}`;
  let id = base, index = 2;
  while (references.some(reference => reference.id === id)) id = `${base}:${index++}`;
  return { reference: { ...candidate, id, snapshot: undefined }, alreadyPresent: false };
}

export class SurfaceSnapshotCommitQueue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(operation: () => Promise<T> | T): Promise<T> {
    const current = this.tail.then(operation, operation);
    this.tail = current.catch(() => undefined);
    return current;
  }
}
