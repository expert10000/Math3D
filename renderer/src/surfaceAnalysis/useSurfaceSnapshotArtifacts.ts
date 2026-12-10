import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { serializeSurfaceAnalysisWorkspace, type SavedSurfaceResultReference, type SurfaceAnalysisWorkspaceDocument } from "./persistence";
import { importPortableSurfaceSnapshot, readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { IndexedDBSurfaceSnapshotArtifacts, loadSurfaceSnapshotReference, persistSurfaceSnapshotArtifact,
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
  const [selectedReferenceId, setSelectedReferenceId] = useState<string | null>(null);
  const selectedRef = useRef(selectedReferenceId); selectedRef.current = selectedReferenceId;
  const error = useCallback((prefix: string, reason: unknown) => setMessage({ kind: "error",
    text: `${prefix}: ${reason instanceof Error ? reason.message : String(reason)}` }), []);

  const clearView = useCallback(() => {
    selectedRef.current = null;
    setSelectedReferenceId(null);
    const clear = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value, savedResults: value.savedResults.map(reference =>
      reference.snapshotArtifact && reference.snapshot ? { ...reference, snapshot: undefined } : reference) });
    documentRef.current = clear(documentRef.current);
    setDocument(clear);
  }, [setDocument]);
  const close = useCallback(() => { generation.current++; clearView(); }, [clearView]);

  const commit = useCallback((reference: SavedSurfaceResultReference) => {
    const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value,
      savedResults: [...value.savedResults.filter(entry => entry.id !== reference.id), reference] });
    const next = update(documentRef.current);
    localStorage.setItem(workspaceKey, serializeSurfaceAnalysisWorkspace(next));
    documentRef.current = next;
    setDocument(update);
  }, [setDocument, workspaceKey]);

  const show = useCallback((loaded: SavedSurfaceResultReference, token: number): boolean => {
    const current = documentRef.current.savedResults.find(reference => reference.id === loaded.id);
    if (generation.current !== token || !current || current.snapshotArtifact?.id !== loaded.snapshotArtifact?.id ||
        (!current.snapshotArtifact && current.snapshot !== loaded.snapshot)) return false;
    const selected = { ...current, snapshot: loaded.snapshot };
    const recovered = readSavedSurfaceSnapshot(selected);
    if (!recovered.snapshot) throw new Error(recovered.error ?? "Saved Surface data is unavailable.");
    const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value, savedResults: value.savedResults.map(reference =>
      reference.id === selected.id ? selected : reference.snapshotArtifact && reference.snapshot ? { ...reference, snapshot: undefined } : reference) });
    documentRef.current = update(documentRef.current);
    setDocument(update);
    selectedRef.current = selected.id;
    setSelectedReferenceId(selected.id);
    return true;
  }, [setDocument]);

  const save = useCallback(async (capture: () => SavedSurfaceResultReference): Promise<boolean> => {
    setMessage(null);
    setPending(count => count + 1);
    try {
      const reference = capture(); // Freeze current inputs before any asynchronous work.
      await queue.run(() => persistSurfaceSnapshotArtifact(reference, store, stored => {
        commit(stored);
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
      const loaded = await loadSurfaceSnapshotReference(reference, store);
      return show(loaded, token) ? "snapshot" : "error";
    } catch (reason) {
      if (token === generation.current) error("Saved Surface snapshot could not be opened", reason);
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
      await queue.run(() => persistSurfaceSnapshotArtifact(incoming, store, stored => {
        const plan = planSurfaceSnapshotImport(documentRef.current.savedResults, stored, incoming.snapshot!);
        imported = plan.reference; alreadyPresent = plan.alreadyPresent;
        commit(imported);
      }));
      show({ ...imported, snapshot: incoming.snapshot }, token);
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
      await queue.run(() => {
        const update = (value: SurfaceAnalysisWorkspaceDocument) => ({ ...value, savedResults: value.savedResults.filter(reference => reference.id !== referenceId) });
        const next = update(documentRef.current);
        localStorage.setItem(workspaceKey, serializeSurfaceAnalysisWorkspace(next));
        documentRef.current = next;
        setDocument(update);
        if (selectedRef.current === referenceId) clearView();
      });
      setMessage({ kind: "saved", text: "Saved reference forgotten; live source and computed results retained." });
    } catch (reason) { error("Saved reference could not be forgotten", reason); }
    finally { setPending(count => count - 1); }
  }, [clearView, error, queue, setDocument, workspaceKey]);

  return { message, busy: pending > 0, selectedReferenceId, save, inspect, importFile, forget, close };
}
