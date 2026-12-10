import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { serializeSurfaceAnalysisWorkspace, type SavedSurfaceResultReference, type SurfaceAnalysisWorkspaceDocument } from "./persistence";
import { importPortableSurfaceSnapshot, readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { IndexedDBSurfaceSnapshotArtifacts, mergeSurfaceSnapshotCheckpoints, persistSurfaceSnapshotArtifact,
  planSurfaceSnapshotImport, SurfaceSnapshotCommitQueue } from "./surfaceSnapshotArtifacts";
import { MAX_SURFACE_PORTABLE_FILE_BYTES } from "./surfaceSnapshotArtifactTypes";
import type { SurfaceSavedResultMessage } from "../components/SurfaceSavedResultsPanel";

/** Owns asynchronous artifact operations, without publishing any result into live analysis. */
export function useSurfaceSnapshotArtifacts(document: SurfaceAnalysisWorkspaceDocument,
  setDocument: Dispatch<SetStateAction<SurfaceAnalysisWorkspaceDocument>>, workspaceKey: string) {
  const documentRef = useRef(document); documentRef.current = document;
  const [store] = useState(() => new IndexedDBSurfaceSnapshotArtifacts());
  const [queue] = useState(() => new SurfaceSnapshotCommitQueue());
  const generation = useRef(0);
  const [message, setMessage] = useState<SurfaceSavedResultMessage | null>(null);
  const [pending, setPending] = useState(0);
  const [selectedSnapshot, setSelectedSnapshot] = useState<SavedSurfaceResultReference | null>(null);
  const selectedRef = useRef<string | null>(null);
  const error = useCallback((prefix: string, reason: unknown) => setMessage({ kind: "error",
    text: `${prefix}: ${reason instanceof Error ? reason.message : String(reason)}` }), []);

  const clearView = useCallback(() => {
    selectedRef.current = null;
    setSelectedSnapshot(null);
  }, []);
  const close = useCallback(() => { generation.current++; clearView(); }, [clearView]);

  const publish = useCallback((update: (value: SurfaceAnalysisWorkspaceDocument) => SurfaceAnalysisWorkspaceDocument, durable: boolean) => {
    const next = update(documentRef.current);
    try { localStorage.setItem(workspaceKey, serializeSurfaceAnalysisWorkspace(next)); }
    catch (reason) { if (!durable) throw reason; } // Checkpoint already committed. This is a startup cache.
    documentRef.current = next;
    setDocument(update);
  }, [setDocument, workspaceKey]);

  useEffect(() => {
    let active = true;
    void queue.run(async () => {
      const checkpoints = await store.restoreReferences(documentRef.current.savedResults);
      if (active) publish(value => ({ ...value, savedResults: mergeSurfaceSnapshotCheckpoints(value.savedResults, checkpoints) }), true);
    }).catch(reason => {
      if (active) error("Could not restore the Surface save index", reason);
    });
    return () => { active = false; };
  }, [error, publish, queue, store]);

  const commit = useCallback(async (reference: SavedSurfaceResultReference) => {
    await store.commitReference(reference, documentRef.current.savedResults.find(entry => entry.id === reference.id));
    const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value,
      savedResults: [...value.savedResults.filter(entry => entry.id !== reference.id), reference] });
    publish(update, true);
  }, [publish, store]);

  const show = useCallback((reference: SavedSurfaceResultReference, loaded: SavedSurfaceResultReference, token: number): boolean => {
    const current = documentRef.current.savedResults.find(entry => entry.id === reference.id);
    if (generation.current !== token || !current || current.snapshotArtifact?.id !== reference.snapshotArtifact?.id ||
        (!current.snapshotArtifact && current.snapshot !== reference.snapshot)) return false;
    const recovered = readSavedSurfaceSnapshot(loaded);
    if (!recovered.snapshot) throw new Error(recovered.error ?? "Saved Surface data is unavailable.");
    selectedRef.current = loaded.id;
    setSelectedSnapshot(loaded);
    return true;
  }, []);

  const save = useCallback(async (capture: () => SavedSurfaceResultReference): Promise<boolean> => {
    setMessage(null);
    setPending(count => count + 1);
    try {
      const reference = capture(); // Freeze current inputs before any asynchronous work.
      await queue.run(() => persistSurfaceSnapshotArtifact(reference, store, async stored => {
        await commit(stored);
        if (selectedRef.current === stored.id) clearView();
      }));
      setMessage({ kind: "saved", text: `Exact Surface snapshot saved in artifact storage: ${reference.label}.` });
      return true;
    } catch (reason) { error("Surface snapshot not saved", reason); return false; }
    finally { setPending(count => count - 1); }
  }, [clearView, commit, error, queue, store]);

  const inspect = useCallback(async (referenceId: string): Promise<"snapshot" | "session" | "error"> => {
    setMessage(null);
    const token = ++generation.current;
    const reference = documentRef.current.savedResults.find(entry => entry.id === referenceId);
    if (!reference) return "error";
    if (selectedRef.current !== referenceId) clearView();
    if (!reference.snapshotArtifact && reference.snapshot === undefined) return "session";
    setPending(count => count + 1);
    try {
      const { loaded, recovered } = await store.inspectReference(reference);
      if (!show(reference, loaded, token)) return "error";
      if (recovered) setMessage({ kind: "status",
        text: "The latest Surface snapshot is missing or damaged. Opened the previous verified save. Import a portable backup to restore the latest version." });
      return "snapshot";
    } catch (reason) {
      if (token === generation.current) {
        clearView();
        error("Saved Surface snapshot could not be opened", reason);
      }
      return "error";
    } finally { setPending(count => count - 1); }
  }, [clearView, error, show, store]);

  const importFile = useCallback(async (file: File): Promise<void> => {
    setMessage(null);
    const token = ++generation.current;
    setPending(count => count + 1);
    try {
      if (file.size > MAX_SURFACE_PORTABLE_FILE_BYTES) throw new Error("Portable Surface snapshot file exceeds the 192 MiB import limit.");
      const serialized = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const incoming = importPortableSurfaceSnapshot(serialized);
      let imported!: SavedSurfaceResultReference, alreadyPresent = false;
      await queue.run(() => persistSurfaceSnapshotArtifact(incoming, store, async stored => {
        const plan = planSurfaceSnapshotImport(documentRef.current.savedResults, stored, incoming.snapshot!);
        imported = plan.reference; alreadyPresent = plan.alreadyPresent;
        await commit(imported);
      }));
      show(imported, { ...imported, snapshot: incoming.snapshot }, token);
      setMessage({ kind: "saved", text: alreadyPresent ? "Surface snapshot already present; its data and existing label were retained."
        : `Portable Surface snapshot imported: ${imported.label}. The active source is unchanged.` });
    } catch (reason) { error("Surface snapshot could not be imported", reason); }
    finally { setPending(count => count - 1); }
  }, [commit, error, queue, show, store]);

  const forget = useCallback(async (referenceId: string): Promise<void> => {
    setMessage(null);
    generation.current++;
    setPending(count => count + 1);
    try {
      await queue.run(async () => {
        const reference = documentRef.current.savedResults.find(entry => entry.id === referenceId);
        if (!reference) return;
        const durable = !!(reference.snapshotArtifact || reference.snapshot);
        if (durable) await store.forgetReference(referenceId);
        const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value, savedResults: value.savedResults.filter(reference => reference.id !== referenceId) });
        publish(update, durable);
        if (selectedRef.current === referenceId) clearView();
      });
      setMessage({ kind: "saved", text: "Saved reference forgotten; live source and computed results retained." });
    } catch (reason) { error("Saved reference could not be forgotten", reason); }
    finally { setPending(count => count - 1); }
  }, [clearView, error, publish, queue, store]);

  return { message, busy: pending > 0, selectedSnapshot, save, inspect, importFile, forget, close };
}
