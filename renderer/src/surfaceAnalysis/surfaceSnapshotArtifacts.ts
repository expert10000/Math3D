import { sha256Checksum } from "@math3d/core";
import type { SavedSurfaceResultReference } from "./persistence";
import { MAX_SURFACE_SNAPSHOT_CHARACTERS, readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { isSurfaceSnapshotArtifact, MAX_SURFACE_ARTIFACT_BYTES, surfaceSnapshotFingerprint, type SurfaceSnapshotArtifact } from "./surfaceSnapshotArtifactTypes";

export const SURFACE_SNAPSHOT_DATABASE = "math3d.surface-snapshot-artifacts.v1";
export const SURFACE_SNAPSHOT_STORE = "snapshots";
const CHECKPOINTS = "references";

type SurfaceSnapshotCheckpoint = {
  id: string;
  current: SavedSurfaceResultReference | null;
  previous?: SavedSurfaceResultReference;
};

export type SurfaceSnapshotRepairTarget = {
  version: "latest" | "previous";
  reference: SavedSurfaceResultReference & { snapshotArtifact: SurfaceSnapshotArtifact };
};

export type SurfaceSnapshotVersionInfo = {
  version: "latest" | "previous";
  backupId?: string;
};

export type SurfaceSnapshotBackupVersion = SurfaceSnapshotVersionInfo & { reference: SavedSurfaceResultReference };

export function sameSurfaceSnapshotReference(reference: SavedSurfaceResultReference, other?: SavedSurfaceResultReference): boolean {
  return other?.id === reference.id && (reference.snapshotArtifact
    ? other.snapshotArtifact?.id === reference.snapshotArtifact.id
    : !other.snapshotArtifact && other.snapshot === reference.snapshot);
}

type SurfaceSnapshotInspection = { repairTargets: SurfaceSnapshotRepairTarget[] } & (
  | { loaded: SavedSurfaceResultReference; recovered: boolean; failure?: never }
  | { loaded: null; recovered: false; failure: string }
);

function repairTarget(version: SurfaceSnapshotRepairTarget["version"], reference?: SavedSurfaceResultReference): SurfaceSnapshotRepairTarget[] {
  return reference && isSurfaceSnapshotArtifact(reference.snapshotArtifact)
    ? [{ version, reference: { ...reference, snapshotArtifact: reference.snapshotArtifact } }]
    : [];
}

class SurfaceSnapshotIntegrityError extends Error {}

function exactReference(reference: SavedSurfaceResultReference): SavedSurfaceResultReference {
  return reference.snapshotArtifact ? { ...reference, snapshot: undefined } : reference;
}

export function mergeSurfaceSnapshotCheckpoints(cached: readonly SavedSurfaceResultReference[], checkpoints: readonly SurfaceSnapshotCheckpoint[]) {
  const merged = new Map(cached.map(reference => [reference.id, reference]));
  for (const { id, current } of checkpoints) {
    if (current) merged.set(id, current);
    else merged.delete(id);
  }
  return [...merged.values()];
}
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
      await hash(bytes) !== artifact.id) throw new SurfaceSnapshotIntegrityError("Saved Surface artifact is missing or corrupted. Import a portable backup to recover it.");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new SurfaceSnapshotIntegrityError("Saved Surface artifact has invalid UTF-8. Import a portable backup to recover it."); }
}

/** Dedicated immutable sidecars follow the Project-resource IDB pattern, outside localStorage's JSON quota. */
export class IndexedDBSurfaceSnapshotArtifacts implements SurfaceSnapshotArtifactStore {
  private readonly factory: IDBFactory | undefined;
  constructor(factory: IDBFactory | undefined = globalThis.indexedDB) { this.factory = factory; }
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!this.factory) { reject(new Error("Surface artifact storage is unavailable in this environment.")); return; }
      let blocked = false;
      const request = this.factory.open(SURFACE_SNAPSHOT_DATABASE, 2);
      request.onupgradeneeded = event => {
        if (event.oldVersion === 0) request.result.createObjectStore(SURFACE_SNAPSHOT_STORE, { keyPath: "id" });
        request.result.createObjectStore(CHECKPOINTS, { keyPath: "id" });
      };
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
    await this.writeArtifact(artifact, bytes);
    return artifact;
  }

  private async writeArtifact(artifact: SurfaceSnapshotArtifact, bytes: Uint8Array,
    repair?: { target: SurfaceSnapshotRepairTarget; latestArtifactId: string }): Promise<void> {
    const db = await this.open();
    try {
      await new Promise<void>((resolve, reject) => {
        const stores = repair ? [SURFACE_SNAPSHOT_STORE, CHECKPOINTS] : [SURFACE_SNAPSHOT_STORE];
        const transaction = db.transaction(stores, "readwrite", { durability: "strict" });
        let written = false;
        let failure: Error | undefined;
        const write = () => {
          const request = transaction.objectStore(SURFACE_SNAPSHOT_STORE).put({ ...artifact, bytes });
          request.onsuccess = () => { written = true; };
        };
        transaction.oncomplete = () => written ? resolve() : reject(new Error("Surface artifact write did not complete."));
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Surface artifact write was aborted."));
        if (!repair) { write(); return; }
        // Check the retained slots in the same transaction as the repair. A stale
        // Inspector must not report success after another window replaces or forgets the row.
        const request = transaction.objectStore(CHECKPOINTS).get(repair.target.reference.id);
        request.onsuccess = () => {
          const entry: SurfaceSnapshotCheckpoint | undefined = request.result;
          const found = repair.target.version === "latest" ? entry?.current : entry?.previous;
          if (entry?.current?.snapshotArtifact?.id === repair.latestArtifactId &&
              found?.snapshotArtifact?.id === artifact.id && found.snapshotArtifact.byteLength === artifact.byteLength) {
            write();
          } else {
            failure = new Error("The saved versions changed. Inspect this result again before repairing it.");
            transaction.abort();
          }
        };
      });
    } finally { db.close(); }
  }

  /** Restore bytes for one retained version without modifying either checkpoint pointer. */
  async repairReference(target: SurfaceSnapshotRepairTarget, latestArtifactId: string, serialized: string): Promise<SavedSurfaceResultReference> {
    const { artifact, bytes } = await surfaceSnapshotArtifactBytes(serialized);
    const expected = target.reference.snapshotArtifact;
    if (artifact.id !== expected.id || artifact.byteLength !== expected.byteLength) {
      throw new Error(`This backup does not match the ${target.version} version (SHA-256 ${surfaceSnapshotFingerprint(expected)}).`);
    }
    const loaded = { ...target.reference, snapshot: serialized };
    const verified = readSavedSurfaceSnapshot(loaded);
    if (!verified.snapshot) throw new Error(verified.error ?? "This backup does not match the recorded Surface result.");
    await this.writeArtifact(artifact, bytes, { target, latestArtifactId });
    return loaded;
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

  private async checkpointTransaction<T>(mode: "readonly" | "readwrite",
    operation: (store: IDBObjectStore, result: (value: T) => void, fail: (reason: unknown) => void) => void): Promise<T> {
    const db = await this.open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(CHECKPOINTS, mode, { durability: "strict" });
        let value: T, finished = false, failure: unknown;
        transaction.oncomplete = () => finished ? resolve(value) : reject(new Error("Surface save index did not complete."));
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Surface save index transaction was aborted."));
        const fail = (reason: unknown) => { failure = reason; transaction.abort(); };
        try {
          operation(transaction.objectStore(CHECKPOINTS), result => { value = result; finished = true; }, fail);
        } catch (reason) { fail(reason); }
      });
    } finally { db.close(); }
  }

  /** Existing inline and metadata-only references still work. For v1 sidecars, seed only absent index entries. */
  async restoreReferences(cached: readonly SavedSurfaceResultReference[]): Promise<SurfaceSnapshotCheckpoint[]> {
    const legacy = cached.filter(reference => reference.snapshotArtifact);
    return this.checkpointTransaction<SurfaceSnapshotCheckpoint[]>(legacy.length ? "readwrite" : "readonly", (store, result) => {
      const request = store.getAll();
      request.onsuccess = () => {
        const entries: SurfaceSnapshotCheckpoint[] = request.result;
        const knownIds = new Set(entries.map(entry => entry.id));
        for (const reference of legacy) {
          if (knownIds.has(reference.id)) continue;
          const entry = { id: reference.id, current: exactReference(reference) };
          store.add(entry);
          entries.push(entry);
        }
        result(entries);
      };
    });
  }

  private checkpoint(id: string): Promise<SurfaceSnapshotCheckpoint | undefined> {
    return this.checkpointTransaction("readonly", (store, result) => {
      const request = store.get(id);
      request.onsuccess = () => result(request.result);
    });
  }

  private writeCheckpoint(entry: SurfaceSnapshotCheckpoint, expected: SurfaceSnapshotCheckpoint | undefined): Promise<void> {
    return this.checkpointTransaction("readwrite", (store, result, fail) => {
      const request = store.get(entry.id);
      request.onsuccess = () => {
        const actual: SurfaceSnapshotCheckpoint | undefined = request.result;
        if (!!actual !== !!expected || actual?.current?.snapshotArtifact?.id !== expected?.current?.snapshotArtifact?.id) {
          fail(new Error("This Surface save changed in another window. Reopen the workspace and retry."));
          return;
        }
        const write = store.put(entry);
        write.onsuccess = () => result(undefined);
      };
    });
  }

  /** The artifact has already committed. Keep one verified predecessor for a same-ID replacement. */
  async commitReference(reference: SavedSurfaceResultReference, cached?: SavedSurfaceResultReference): Promise<void> {
    const entry = await this.checkpoint(reference.id);
    const prior = entry ? entry.current : cached;
    let previous = entry?.previous;
    if (prior && prior.snapshotArtifact?.id !== reference.snapshotArtifact?.id && (prior.snapshotArtifact || prior.snapshot)) {
      try {
        await loadSurfaceSnapshotReference(prior, this);
        previous = exactReference(prior);
      } catch (reason) {
        if (!(reason instanceof SurfaceSnapshotIntegrityError)) throw reason;
      }
    }
    await this.writeCheckpoint({ id: reference.id, current: exactReference(reference), previous }, entry);
  }

  /** A durable tombstone prevents older localStorage metadata from resurrecting a forgotten snapshot. */
  async forgetReference(id: string): Promise<void> {
    const entry = await this.checkpoint(id);
    await this.writeCheckpoint({ id, current: null }, entry);
  }

  /** List retained versions without loading their artifact payloads. */
  async backupVersions(reference: SavedSurfaceResultReference): Promise<SurfaceSnapshotBackupVersion[]> {
    const entry = reference.snapshotArtifact ? await this.checkpoint(reference.id) : undefined;
    if (entry && entry.current?.snapshotArtifact?.id !== reference.snapshotArtifact?.id) {
      throw new Error("The saved versions changed. Reopen the workspace and try again.");
    }
    const latest = entry?.current ?? reference;
    const describe = async (version: SurfaceSnapshotBackupVersion["version"], retained: SavedSurfaceResultReference) => {
      // Legacy inline saves do not have a recorded artifact descriptor. Give
      // their export the same content-based ID as a newly stored snapshot.
      const inline = retained.snapshot;
      const artifact = retained.snapshotArtifact ??
        (inline && inline.length <= MAX_SURFACE_SNAPSHOT_CHARACTERS ? (await surfaceSnapshotArtifactBytes(inline)).artifact : undefined);
      return { version, reference: retained, backupId: artifact ? surfaceSnapshotFingerprint(artifact) : undefined };
    };
    const versions = [await describe("latest", latest)];
    if (entry?.previous) versions.push(await describe("previous", entry.previous));
    return versions;
  }

  /** Verify the exact requested slot, then check it is still retained before presenting it. */
  async loadRetainedVersion(reference: SavedSurfaceResultReference, target: SurfaceSnapshotBackupVersion): Promise<SavedSurfaceResultReference> {
    const loaded = await loadSurfaceSnapshotReference(target.reference, this);
    const retained = (await this.backupVersions(reference)).find(entry => entry.version === target.version);
    if (!sameSurfaceSnapshotReference(target.reference, retained?.reference)) {
      throw new Error("The saved versions changed. Reopen this result's versions and try again.");
    }
    return loaded;
  }

  async inspectReference(reference: SavedSurfaceResultReference): Promise<SurfaceSnapshotInspection> {
    try {
      return { loaded: await loadSurfaceSnapshotReference(reference, this), recovered: false, repairTargets: [] };
    } catch (reason) {
      if (!(reason instanceof SurfaceSnapshotIntegrityError)) throw reason;
      const entry = await this.checkpoint(reference.id);
      if (!entry?.current?.snapshotArtifact || entry.current.snapshotArtifact.id !== reference.snapshotArtifact?.id) throw reason;
      const repairTargets = repairTarget("latest", entry.current);
      if (!entry.previous) return { loaded: null, recovered: false, repairTargets, failure: reason.message };
      try {
        return { loaded: await loadSurfaceSnapshotReference(entry.previous, this), recovered: true, repairTargets };
      } catch (fallbackError) {
        if (!(fallbackError instanceof SurfaceSnapshotIntegrityError)) throw fallbackError;
        return {
          loaded: null,
          recovered: false,
          repairTargets: [...repairTargets, ...repairTarget("previous", entry.previous)],
          failure: "The latest and previous Surface snapshots are both missing or damaged.",
        };
      }
    }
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
  if (!recovered.snapshot) throw new SurfaceSnapshotIntegrityError(recovered.error ?? "This Surface reference has no saved numerical snapshot.");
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
