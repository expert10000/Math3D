import { describe, expect, it } from "vitest";
import { ARCHITECTURE_PROJECTION, ARCHITECTURE_NODES, ARCHITECTURE_EDGES, createArchitectureProjection,
  SCIENTIFIC_CAPABILITY_REGISTRY, MATHEMATICAL_INTRINSIC_OPERATORS, architectureEntriesForNode } from "@math3d/core";

describe("MK-ARCH-01 read-only architecture projection", () => {
  it("preserves every existing registry identity, object and operation", () => {
    const entries = ARCHITECTURE_PROJECTION.entries.filter(e => e.origin === "scientific-registry");
    expect(entries.map(e=>e.id).sort()).toEqual(SCIENTIFIC_CAPABILITY_REGISTRY.capabilities.map(e=>e.id).sort());
    for (const entry of entries) {
      expect(entry.record).toBe(SCIENTIFIC_CAPABILITY_REGISTRY.getCapability(entry.id));
      expect(entry.operations.map(o=>o.id).sort()).toEqual(SCIENTIFIC_CAPABILITY_REGISTRY.operations
        .filter(o=>o.capabilityIds.includes(entry.id)).map(o=>o.id).sort());
    }
  });
  it("keeps local native declarations distinct from operation registrations", () => {
    const entry = ARCHITECTURE_PROJECTION.entries.find(e=>e.id===MATHEMATICAL_INTRINSIC_OPERATORS.laplaceBeltrami);
    expect(entry).toMatchObject({ origin:"native-source", providerIds:["native"], module:"surface" });
    expect(architectureEntriesForNode("native")).toContain(entry);
    expect(architectureEntriesForNode("broker")).not.toContain(entry);
    expect(architectureEntriesForNode("wolfram")).toEqual([]);
  });
  it("contains both kernels and a DAG of real node references", () => {
    expect(ARCHITECTURE_NODES.map(n=>n.id)).toEqual(expect.arrayContaining(["application-kernel","mathematical-kernel","broker"]));
    expect(ARCHITECTURE_EDGES.every(e=>ARCHITECTURE_NODES.some(n=>n.id===e.from)&&ARCHITECTURE_NODES.some(n=>n.id===e.to))).toBe(true);
    expect(createArchitectureProjection()).toEqual(ARCHITECTURE_PROJECTION);
    expect(createArchitectureProjection({capabilities:[...SCIENTIFIC_CAPABILITY_REGISTRY.capabilities].reverse(),
      operations:[...SCIENTIFIC_CAPABILITY_REGISTRY.operations].reverse()})).toEqual(ARCHITECTURE_PROJECTION);
  });
  it("rejects duplicate capability IDs, unknown endpoints and cycles", () => {
    const capability=SCIENTIFIC_CAPABILITY_REGISTRY.capabilities[0]!;
    expect(()=>createArchitectureProjection({capabilities:[capability,capability],operations:[]},[])).toThrow(/duplicate/);
    expect(()=>createArchitectureProjection(undefined,[],ARCHITECTURE_NODES.slice(1),ARCHITECTURE_EDGES)).toThrow(/reference/);
    expect(()=>createArchitectureProjection(undefined,[],ARCHITECTURE_NODES,[...ARCHITECTURE_EDGES,
      {from:"results",to:"applications",kind:"conceptual-flow"}])).toThrow(/Cyclic/);
  });
});
