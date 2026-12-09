import { describe, expect, it } from "vitest";
import type { ScientificSourceGeneration } from "@math3d/core";
import { captureMeshOperationSourceGuard } from "./meshOperationSourceGuard";

const source = (): ScientificSourceGeneration => ({ documentId: "mesh:a", revision: 1,
  structuralHash: "sha256:a", generation: 1 } as ScientificSourceGeneration);

describe("Mesh operation source guard", () => {
  it.each(["documentId", "revision", "structuralHash", "generation"] as const)("rejects a changed %s even with identical display labels", key => {
    const current = source();
    const guard = captureMeshOperationSourceGuard(() => current, () => 1);
    expect(guard()).toBe(true);
    Object.assign(current, { [key]: typeof current[key] === "number" ? 2 : "different" });
    expect(guard()).toBe(false);
  });
  it("allows preview publications for the same native source and rejects source removal", () => {
    let current: ScientificSourceGeneration | null = source(), publication = 1;
    const guard = captureMeshOperationSourceGuard(() => current, () => publication);
    publication++;
    current = { ...current! };
    expect(guard()).toBe(true);
    current = null;
    expect(guard()).toBe(false);
  });
  it("tracks publication identity when no native document exists", () => {
    let current: ScientificSourceGeneration | null = null, publication = 1;
    const guard = captureMeshOperationSourceGuard(() => current, () => publication);
    expect(guard()).toBe(true);
    publication++;
    expect(guard()).toBe(false);
    const second = captureMeshOperationSourceGuard(() => current, () => publication);
    current = source();
    expect(second()).toBe(false);
  });
});
