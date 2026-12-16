import { canonicalJsonStringify, createMeshCommandState, MESH_COMMAND_TYPES, meshCommandDefinitions, projectCommandTransaction, type DocumentIdentity, type MeshCommandState, type MeshDocument, type MeshDocumentSource } from "@math3d/core";
import { createInMemoryDocumentKernel } from "@math3d/kernel";
import type { MeshReplayPackage } from "./meshDocumentAdapter";

/** Replay verification is independent of buffer availability. Activation checks sidecars separately. */
export type MeshReplayBundle = Omit<MeshReplayPackage, "resources">;
export const meshReplayResourceReferences = (bundle: MeshReplayBundle) => {
  const checkpoint = bundle.checkpoint.document.source.resource;
  const references = new Map([[checkpoint.id, checkpoint]]);
  for (const transaction of bundle.transactions) for (const command of [...transaction.commands, ...transaction.inverseCommands]) {
    if (command.command.type === MESH_COMMAND_TYPES.commitResource) {
      const { resource } = (command.command.payload as unknown as { source: MeshDocumentSource }).source;
      references.set(resource.id, resource);
    }
  }
  return [...references.values()];
};

export const restoreMeshReplayKernel = (bundle: MeshReplayBundle, visit?: (document: MeshDocument) => void) => {
  if (!bundle || !Array.isArray(bundle.transactions) || bundle.transactions.length > 100 ||
    !Number.isSafeInteger(bundle.cursor) || bundle.cursor < 0 || bundle.cursor > bundle.transactions.length)
    throw new TypeError("Invalid or oversized Mesh replay history.");
  const kernel = createInMemoryDocumentKernel({ initialState: createMeshCommandState(bundle.checkpoint.document, bundle.checkpoint.committedSelection), commandDefinitions: meshCommandDefinitions, historyLimit: 100 });
  if (visit) visit(kernel.query(state => state.document) as MeshDocument);
  for (const transaction of bundle.transactions) {
    const before = kernel.query((state) => state) as MeshCommandState;
    const result = kernel.transact({ transactionId: transaction.transactionId, commands: transaction.commands, mode: "replay", history: { kind: "reversible", inverseCommands: transaction.inverseCommands } });
    if (!result.ok || result.event.stateHash !== transaction.stateHash) throw new TypeError(`Mesh replay transaction '${transaction.transactionId}' failed.`);
    const after = kernel.query(state => state) as MeshCommandState;
    const inverse = projectCommandTransaction(after, transaction.inverseCommands, meshCommandDefinitions, "replay");
    if (!inverse.ok || canonicalJsonStringify({ ...inverse.state, document: { ...inverse.state.document, identity: { ...inverse.state.document.identity, revision: before.document.identity.revision } } }) !== canonicalJsonStringify(before))
      throw new TypeError(`Mesh replay inverse '${transaction.transactionId}' does not restore its source and selection.`);
    visit?.(after.document);
  }
  for (let index = bundle.transactions.length; index > bundle.cursor; index--) if (!kernel.undo().ok) throw new TypeError("Mesh replay cursor could not be restored.");
  return kernel;
};
export const meshReplayState = (bundle: MeshReplayBundle): MeshCommandState => restoreMeshReplayKernel(bundle).query((state) => state) as MeshCommandState;

/** Find an exact recorded document during verified forward replay, without moving the editor cursor. */
export function findMeshReplayDocument(bundle: MeshReplayBundle, expected: DocumentIdentity, match: (document: MeshDocument) => boolean): MeshDocument | null {
  let retained: MeshDocument | null = null;
  const kernel = restoreMeshReplayKernel(bundle, document => {
    if (!retained && match(document)) retained = document;
  });
  const current = kernel.query(state => state.document) as MeshDocument;
  const { id, revision, structuralHash } = current.identity;
  if (id !== expected.id || revision !== expected.revision || structuralHash !== expected.structuralHash) {
    throw new TypeError("Mesh replay does not match the saved Project revision.");
  }
  return match(current) ? current : retained;
}
