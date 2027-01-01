import { expect, it } from "vitest";
import { selectionChannel } from "./liveSelection";
it("validates the revision and cursor, rejects echoes and expires detached subscriptions", () => {
  const bus = selectionChannel("mesh-r2", p => p.kind === "face" && p.index === 0);
  const face = { kind: "face", index: 0 } as const;
  const seen: number[] = [];
  const off = bus.subscribe(e => {
    seen.push(e.sequence);
    expect(bus.publish(e.revision, e.sequence, e.pick)).toBe(false);
  });
  expect(bus.publish("mesh-r1", 0, face)).toBe(false);
  expect(bus.publish("mesh-r2", 0, { ...face, index: 1 })).toBe(false);
  expect(bus.publish("mesh-r2", 0, face)).toBe(true);
  expect(bus.publish("mesh-r2", 0, face)).toBe(false);
  off();
  expect(bus.publish("mesh-r2", 1, face)).toBe(true);
  expect(seen).toEqual([1]);
});
