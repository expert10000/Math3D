import {
  TOPOLOGY_COMMAND_TYPES,
  canonicalJsonStringify,
  createCommandEnvelope,
  createDocumentIdentity,
  createStableDocumentId,
  createTopologyCommandState,
  createTopologyDocument,
  createTopologyReplayBundle,
  replayTopologyCommandLog,
  projectCommandTransaction,
  structuralHash,
  topologyCommandDefinitions,
  type CanonicalJsonValue,
  type CommandOrigin,
  type TopologyCommandState,
  type TopologyDocument,
  type TopologyReplayBundle,
  type TopologyReplayTransaction,
  type TopologyDocumentSource,
  type ScientificSourceGeneration,
} from "@math3d/core";
import { createInMemoryDocumentKernel, type InMemoryDocumentKernel } from "@math3d/kernel";
import { cloneFundamentalDiagram } from "./quotientBuilder";
import type { FundamentalDiagram } from "./types";

const HISTORY_LIMIT = 100;

const toModel = (diagram: FundamentalDiagram): Readonly<Record<string, CanonicalJsonValue>> =>
  JSON.parse(JSON.stringify(diagram)) as Record<string, CanonicalJsonValue>;

const sourceFor = (documentId: ReturnType<typeof createStableDocumentId>, diagram: FundamentalDiagram): TopologyDocumentSource => ({
  sourceId: `${documentId}/source`,
  kind: "fundamental-diagram",
  model: toModel(diagram),
});

const initialStateFor = (diagram: FundamentalDiagram) => {
  const documentId = createStableDocumentId("topology", { workflow: "fundamental-diagram-editor", diagramId: diagram.id });
  const source = sourceFor(documentId, diagram);
  return createTopologyCommandState(createTopologyDocument({
    identity: createDocumentIdentity(documentId, source),
    source,
    canonicalComplex: null,
    results: [],
    displayRealizations: [],
    provenance: {
      origin: "current-format-adapter",
      sourceFormat: "math3d-topology-editor",
      sourceVersion: 2,
      diagnostics: [],
    },
  }));
};

const diagramFromKernel = (kernel: InMemoryDocumentKernel<ReturnType<typeof initialStateFor>>): FundamentalDiagram =>
  cloneFundamentalDiagram(kernel.query((state) => state.document.source.model) as unknown as FundamentalDiagram);

/**
 * Compatibility bridge for the current React editor. Existing editing helpers create
 * a candidate source; only completed interactions cross this command boundary.
 */
export class TopologyDiagramCommandAdapter {
  #kernel: InMemoryDocumentKernel<ReturnType<typeof initialStateFor>>;
  #replayCheckpoint: TopologyCommandState;
  #replayTransactions: TopologyReplayTransaction[] = [];
  #replayCursor = 0;
  #sequence = 0;
  #completedTransactions = 0;

  constructor(diagram: FundamentalDiagram | TopologyDocument) {
    const initialState = "format" in diagram ? createTopologyCommandState(diagram) : initialStateFor(diagram);
    this.#replayCheckpoint = initialState;
    this.#kernel = this.#createKernel(initialState);
  }

  get completedTransactions(): number {
    return this.#completedTransactions;
  }

  get canUndo(): boolean {
    return this.#replayCursor > 0;
  }

  get canRedo(): boolean {
    return this.#replayCursor < this.#replayTransactions.length;
  }

  historyState(): Readonly<{ undoCount: number; redoCount: number }> {
    return {
      undoCount: this.#replayCursor,
      redoCount: this.#replayTransactions.length - this.#replayCursor,
    };
  }

  current(): FundamentalDiagram {
    return diagramFromKernel(this.#kernel);
  }

  document(): TopologyDocument {
    return this.#kernel.query((state) => state.document) as TopologyDocument;
  }

  /** Read the small kernel identity only; job freshness checks must not rerun analysis. */
  sourceGeneration(generation = 1): ScientificSourceGeneration {
    if (!Number.isSafeInteger(generation) || generation < 1) {
      throw new TypeError("Topology source generation must be a positive safe integer.");
    }
    return this.#kernel.query(({ document }) => ({
      documentId: document.identity.id,
      revision: document.identity.revision,
      structuralHash: document.identity.structuralHash,
      generation,
    }));
  }

  exportReplay(): TopologyReplayBundle {
    this.#synchronizeReplayRevision();
    return createTopologyReplayBundle(this.#replayCheckpoint, this.#replayTransactions, this.#replayCursor);
  }

  static restore(replay: TopologyReplayBundle): TopologyDiagramCommandAdapter {
    const replayed = replayTopologyCommandLog(replay);
    if (!replayed.ok) throw new TypeError(replayed.errors.join(" "));
    const adapter = new TopologyDiagramCommandAdapter(replay.checkpoint.document);
    adapter.#kernel = adapter.#createKernel(replay.checkpoint);
    adapter.#replayCheckpoint = replay.checkpoint;
    adapter.#replayTransactions = [];
    adapter.#replayCursor = 0;
    for (const transaction of replay.transactions) {
      const result = adapter.#kernel.transact({
        transactionId: transaction.transactionId,
        commands: transaction.commands,
        mode: "replay",
        history: { kind: "reversible", inverseCommands: transaction.inverseCommands },
      });
      if (!result.ok || result.event.stateHash !== transaction.stateHash) {
        throw new TypeError(`Could not restore replay transaction '${transaction.transactionId}'.`);
      }
      adapter.#replayTransactions.push(transaction);
      adapter.#replayCursor += 1;
    }
    for (let index = replay.transactions.length; index > replay.cursor; index -= 1) {
      const undone = adapter.#kernel.undo();
      if (!undone.ok) throw new TypeError("Could not restore the persisted replay cursor.");
      adapter.#replayCursor -= 1;
    }
    // Command IDs end in /forward or /inverse; the transaction carries the
    // numeric sequence needed to avoid reusing IDs when editing after reopen.
    adapter.#sequence = Math.max(0, ...replay.transactions.map((transaction) =>
      Number(transaction.transactionId.match(/\/(\d+)$/)?.[1] ?? 0)
    ));
    adapter.#completedTransactions = 0;
    return adapter;
  }

  static fromDocument(document: TopologyDocument): TopologyDiagramCommandAdapter {
    return this.restore(createTopologyReplayBundle(createTopologyCommandState(document), [], 0));
  }

  /**
   * Imports the released v2 snapshot history into the command kernel once. No
   * legacy snapshot is used as an undo/redo fallback after this boundary.
   */
  static restoreLegacyHistory(
    current: FundamentalDiagram,
    undoHistory: readonly FundamentalDiagram[],
    redoHistory: readonly FundamentalDiagram[]
  ): TopologyDiagramCommandAdapter {
    // Retain the nearest redo states and use the remaining bounded window for
    // undo. Advancing the checkpoint must never move the reopened current source.
    const redo = redoHistory.slice(-HISTORY_LIMIT);
    const undoBudget = HISTORY_LIMIT - redo.length;
    const undo = undoBudget > 0 ? undoHistory.slice(-undoBudget) : [];
    const adapter = new TopologyDiagramCommandAdapter(undo[0] ?? current);
    for (let index = 1; index < undo.length; index += 1) {
      adapter.commit(undo[index]!, { kind: "import", sourceId: "topology-v2-history-migration" });
    }
    adapter.commit(current, { kind: "import", sourceId: "topology-v2-history-migration" });
    const currentCursor = adapter.historyState().undoCount;
    for (const diagram of [...redo].reverse()) {
      adapter.commit(diagram, { kind: "import", sourceId: "topology-v2-history-migration" });
    }
    while (adapter.historyState().undoCount > currentCursor) adapter.undo();
    return adapter;
  }

  /** Pointer/hover previews are deliberately detached from command history. */
  preview(next: FundamentalDiagram): FundamentalDiagram {
    return cloneFundamentalDiagram(next);
  }

  /** Canonical CW/simplicial sources use the same command log as diagrams. */
  commitSource(next: TopologyDocumentSource): TopologyDocument {
    const previous = this.document().source;
    if (canonicalJsonStringify(next) === canonicalJsonStringify(previous)) return this.document();
    const transactionId = this.#nextId("edit");
    const command = (suffix: string, source: TopologyDocumentSource) => createCommandEnvelope({ commandId: `${transactionId}/${suffix}`, origin: { kind: "interactive", sourceId: "topology-source-editor" }, command: { type: TOPOLOGY_COMMAND_TYPES.replaceSource, payload: source as unknown as CanonicalJsonValue } });
    const forward = command("forward", next), inverse = command("inverse", previous);
    const result = this.#kernel.transact({ transactionId, commands: [forward], history: { kind: "reversible", inverseCommands: [inverse] } });
    if (!result.ok) throw new TypeError(result.errors.map((error) => error.message).join(" "));
    this.#replayTransactions.splice(this.#replayCursor);
    this.#replayTransactions.push({ transactionId, commands: [forward], inverseCommands: [inverse], stateHash: result.event.stateHash });
    this.#replayCursor += 1; this.#trimReplayHistory();
    return this.document();
  }

  commit(next: FundamentalDiagram, origin: CommandOrigin = { kind: "interactive", sourceId: "topology-diagram-editor" }): FundamentalDiagram {
    const previous = this.current();
    if (JSON.stringify(previous) === JSON.stringify(next)) return previous;
    const transactionId = this.#nextId("edit");
    const forwardCommand = this.#replaceCommand(`${transactionId}/forward`, next, origin);
    const inverseCommand = this.#replaceCommand(`${transactionId}/inverse`, previous, { kind: "system", sourceId: "topology-undo" });
    const result = this.#kernel.transact({
      transactionId,
      commands: [forwardCommand],
      history: {
        kind: "reversible",
        inverseCommands: [inverseCommand],
      },
    });
    if (!result.ok) throw new Error(result.errors.map((entry) => entry.message).join(" "));
    this.#replayTransactions.splice(this.#replayCursor);
    this.#replayTransactions.push({
      transactionId,
      commands: [forwardCommand],
      inverseCommands: [inverseCommand],
      stateHash: result.event.stateHash,
    });
    this.#replayCursor += 1;
    this.#trimReplayHistory();
    return this.current();
  }

  /** Controlled import is a command boundary and intentionally clears edit history. */
  import(next: FundamentalDiagram): FundamentalDiagram {
    const transactionId = this.#nextId("import");
    const result = this.#kernel.transact({
      transactionId,
      mode: "import",
      commands: [this.#replaceCommand(`${transactionId}/source`, next, { kind: "import", sourceId: "topology-file" })],
      history: { kind: "irreversible" },
    });
    if (!result.ok) throw new Error(result.errors.map((entry) => entry.message).join(" "));
    this.#replayCheckpoint = this.#kernel.query((state) => state) as TopologyCommandState;
    this.#replayTransactions = [];
    this.#replayCursor = 0;
    return this.current();
  }

  undo(): FundamentalDiagram | null {
    const result = this.#kernel.undo();
    if (result.ok) this.#replayCursor = Math.max(0, this.#replayCursor - 1);
    return result.ok ? this.current() : null;
  }

  undoSource(): TopologyDocument | null {
    const result = this.#kernel.undo();
    if (result.ok) this.#replayCursor = Math.max(0, this.#replayCursor - 1);
    return result.ok ? this.document() : null;
  }

  redoSource(): TopologyDocument | null {
    const result = this.#kernel.redo();
    if (result.ok) this.#replayCursor = Math.min(this.#replayTransactions.length, this.#replayCursor + 1);
    return result.ok ? this.document() : null;
  }

  redo(): FundamentalDiagram | null {
    const result = this.#kernel.redo();
    if (result.ok) this.#replayCursor = Math.min(this.#replayTransactions.length, this.#replayCursor + 1);
    return result.ok ? this.current() : null;
  }

  /** Preset/template changes establish a new editor session rather than an edit. */
  reset(next: FundamentalDiagram): FundamentalDiagram {
    const initialState = initialStateFor(next);
    this.#kernel = this.#createKernel(initialState);
    this.#replayCheckpoint = initialState;
    this.#replayTransactions = [];
    this.#replayCursor = 0;
    return this.current();
  }

  #createKernel(state: TopologyCommandState) {
    const kernel = createInMemoryDocumentKernel({
      initialState: state,
      commandDefinitions: topologyCommandDefinitions,
      historyLimit: HISTORY_LIMIT,
    });
    kernel.subscribe(() => { this.#completedTransactions += 1; });
    return kernel;
  }

  #nextId(kind: string): string {
    this.#sequence += 1;
    return `topology/${kind}/${this.#sequence}`;
  }

  #trimReplayHistory(): void {
    while (this.#replayTransactions.length > HISTORY_LIMIT) {
      const oldest = this.#replayTransactions[0]!;
      const projected = projectCommandTransaction(this.#replayCheckpoint, oldest.commands, topologyCommandDefinitions, "replay");
      if (!projected.ok) throw new Error("Could not advance the Topology replay checkpoint.");
      this.#replayCheckpoint = projected.state;
      this.#replayTransactions.shift();
      this.#replayCursor -= 1;
    }
  }

  #synchronizeReplayRevision(): void {
    // Undo/redo also advance source revisions. A pruned redo branch no longer
    // records those operations, so lift the checkpoint revision rather than
    // reverting the live identity or publishing results for an older revision.
    const project = (checkpoint: TopologyCommandState, recordHashes: boolean) => {
      let state = checkpoint;
      for (let index = 0; index < this.#replayTransactions.length; index += 1) {
        const transaction = this.#replayTransactions[index]!;
        const result = projectCommandTransaction(state, transaction.commands, topologyCommandDefinitions, "replay");
        if (!result.ok) throw new Error("Could not project the Topology replay history.");
        state = result.state;
        if (recordHashes) this.#replayTransactions[index] = { ...transaction, stateHash: structuralHash(state) };
      }
      for (let index = this.#replayTransactions.length - 1; index >= this.#replayCursor; index -= 1) {
        const result = projectCommandTransaction(state, this.#replayTransactions[index]!.inverseCommands, topologyCommandDefinitions, "replay");
        if (!result.ok) throw new Error("Could not project the Topology replay cursor.");
        state = result.state;
      }
      return state;
    };
    const replayed = project(this.#replayCheckpoint, false);
    const live = this.document();
    const revisionOffset = live.identity.revision - replayed.document.identity.revision;
    if (revisionOffset === 0) return;
    this.#replayCheckpoint = {
      ...this.#replayCheckpoint,
      document: { ...this.#replayCheckpoint.document, identity: {
        ...this.#replayCheckpoint.document.identity,
        revision: this.#replayCheckpoint.document.identity.revision + revisionOffset,
      } },
    };
    project(this.#replayCheckpoint, true);
  }

  #replaceCommand(commandId: string, diagram: FundamentalDiagram, origin: CommandOrigin) {
    const sourceId = this.#kernel.query((state) => state.document.source.sourceId);
    return createCommandEnvelope({
      commandId,
      origin,
      command: {
        type: TOPOLOGY_COMMAND_TYPES.replaceSource,
        payload: { sourceId, kind: "fundamental-diagram", model: toModel(diagram) },
      },
    });
  }
}
