import { describe, expect, it } from "vitest";
import { captureMeshBooleanOperandGuard, type MeshBooleanSceneSnapshot } from "./meshBooleanOperandGuard";

describe("Mesh Boolean operand authority", () => {
  it("accepts unchanged B across unrelated scene changes", () => {
    const b = { id: "b" };
    let scene: MeshBooleanSceneSnapshot = { objects: [b], datasets: [], selectedId: "b", generation: 1 };
    const guard = captureMeshBooleanOperandGuard(() => scene, "b", () => 1);
    scene = { ...scene, objects: [b, { id: "other" }], generation: 2 };
    expect(guard()).toBe(true);
  });
  it.each(["edit", "remove", "reselect", "revision"])("rejects B after %s", change => {
    const b = { id: "b" };
    let scene: MeshBooleanSceneSnapshot = { objects: [b], datasets: [], selectedId: "b", generation: 1 }, revision = 1;
    const guard = captureMeshBooleanOperandGuard(() => scene, "b", () => revision);
    if (change === "edit") scene = { ...scene, objects: [{ ...b }] };
    if (change === "remove") scene = { ...scene, objects: [] };
    if (change === "reselect") scene = { ...scene, selectedId: "other" };
    if (change === "revision") revision++;
    expect(guard()).toBe(false);
  });
  it("does not adopt an object that appeared after capturing a missing operand", () => {
    let scene: MeshBooleanSceneSnapshot = { objects: [], datasets: [], selectedId: "b", generation: 1 };
    const guard = captureMeshBooleanOperandGuard(() => scene, "b", () => 0);
    scene = { ...scene, objects: [{ id: "b" }] };
    expect(guard()).toBe(false);
  });
  it("allows a pending Auto Union copy, then tracks its published revision", () => {
    const b = { id: "copy" };
    let scene: MeshBooleanSceneSnapshot = { objects: [], datasets: [], selectedId: null, generation: 1 }, revision = 0;
    const guard = captureMeshBooleanOperandGuard(() => scene, "copy", () => revision, b);
    expect(guard()).toBe(true);
    scene = { ...scene, datasets: [b], selectedId: "copy", generation: 2 }; revision = 1;
    expect(guard()).toBe(true);
    revision++;
    expect(guard()).toBe(false);
  });
  it("rejects an Auto Union copy removed or replaced before its first completion", () => {
    const b = { id: "copy" };
    let scene: MeshBooleanSceneSnapshot = { objects: [], datasets: [], selectedId: null, generation: 1 };
    const guard = captureMeshBooleanOperandGuard(() => scene, "copy", () => 0, b);
    scene = { ...scene, generation: 3 };
    expect(guard()).toBe(false);
    scene = { ...scene, selectedId: "copy", datasets: [{ ...b }] };
    expect(guard()).toBe(false);
  });
  it("rejects reselection while an Auto Union copy is still pending", () => {
    let scene: MeshBooleanSceneSnapshot = { objects: [], datasets: [], selectedId: "old", generation: 1 };
    const guard = captureMeshBooleanOperandGuard(() => scene, "copy", () => 0, { id: "copy" });
    scene = { ...scene, selectedId: "other" };
    expect(guard()).toBe(false);
  });
});
