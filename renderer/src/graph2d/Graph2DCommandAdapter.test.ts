import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, panGraph2DViewport, zoomGraph2DViewport } from "@math3d/core";
import { Graph2DCommandAdapter } from "./Graph2DCommandAdapter";

describe("Graph2D viewport kernel history", () => {
  it("keeps gesture previews outside history and commits one reversible viewport command", () => {
    const document = createEmptyGraph2DDocument("viewport-history");
    const adapter = new Graph2DCommandAdapter(document);
    const size = { width: 800, height: 600 };
    const preview1 = panGraph2DViewport(document.display.viewport, size, { x: 10, y: 0 });
    const preview2 = panGraph2DViewport(document.display.viewport, size, { x: 30, y: 0 });
    const preview3 = zoomGraph2DViewport(preview2, size, { x: 400, y: 300 }, 1.2);
    expect(preview1).not.toEqual(preview3);
    expect(adapter.history().undoDepth).toBe(0);
    const committed = adapter.commitViewport(preview3);
    expect(adapter.history().undoDepth).toBe(1);
    expect(committed.display.viewport).toEqual(preview3);
    expect(committed.identity).toEqual(document.identity);
    expect(adapter.undo()?.display.viewport).toEqual(document.display.viewport);
    expect(adapter.redo()?.display.viewport).toEqual(preview3);
  });

  it("rejects a valid viewport inverse that would undo to different content", () => {
    const document = createEmptyGraph2DDocument("viewport-inverse");
    const adapter = new Graph2DCommandAdapter(document);
    const viewport = { ...document.display.viewport, xMin: document.display.viewport.xMin - 1 };
    adapter.commitViewport(viewport);
    const replay = adapter.exportReplay();
    expect(Graph2DCommandAdapter.restore(replay).undo()).toEqual(document);

    const [transaction] = replay.transactions;
    const [inverse] = transaction!.inverseCommands;
    const corrupt = { ...replay, transactions: [{ ...transaction!, inverseCommands: [
      { ...inverse!, command: { ...inverse!.command, payload: { viewport } } },
    ] }] };
    expect(() => Graph2DCommandAdapter.restore(corrupt)).toThrow("Graph replay inverse failed verification.");
  });
});

describe("Graph2D authoring kernel history", () => {
  it("commits source and display atomically and restores both with one undo", () => {
    const before = createEmptyGraph2DDocument("authoring-history");
    const adapter = new Graph2DCommandAdapter(before);
    const draft = { label: "f", expression: "sin(x)", domain: { min: -10, max: 10, includeMin: true, includeMax: true },
      style: { color: "#123456", lineWidth: 2, lineStyle: "solid" as const, visible: true } };
    const scene = applyGraph2DAuthoring(adapter.document(), { type: "create", draft });
    const committed = adapter.commitScene(scene, "create");
    expect(committed.source.objects).toHaveLength(1);
    expect(committed.display.objects).toHaveLength(1);
    expect(committed.identity.revision).toBe(before.identity.revision + 1);
    expect(adapter.history().undoDepth).toBe(1);
    expect(adapter.undo()?.source.objects).toHaveLength(0);
    expect(adapter.document().display.objects).toHaveLength(0);
    expect(adapter.redo()?.source.objects).toHaveLength(1);
  });
});

describe("Graph2D selection kernel history", () => {
  it("commits a mathematical probe without changing source identity", () => {
    const before = createEmptyGraph2DDocument("selection-history");
    const adapter = new Graph2DCommandAdapter(before);
    const scene = applyGraph2DAuthoring(adapter.document(), { type: "create", draft: {
      label: "f", expression: "x", domain: { min: -10, max: 10, includeMin: true, includeMax: true },
      style: { color: "#123456", lineWidth: 2, lineStyle: "solid", visible: true } } });
    const authored = adapter.commitScene(scene, "create");
    const selected = adapter.commitSelection({ objectId: "function_1", probe: { objectId: "function_1", x: 2, y: 2 } });
    expect(selected.identity).toEqual(authored.identity);
    expect(adapter.history().undoDepth).toBe(2);
    expect(adapter.undo()?.selection.probe).toBe(null);
    expect(adapter.redo()?.selection.probe?.x).toBe(2);
  });
});
