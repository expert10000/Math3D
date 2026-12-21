import { it, expect } from "vitest";
import {
  examples,
  experiment,
  historyRows,
  saveExperiment,
} from "./experiment";
it("I105 reloads all three recipes and distinguishes a new source generation", () => {
  let raw = "[]";
  const storage = {
    getItem: () => raw,
    setItem: (_k: string, value: string) => {
      raw = value;
    },
  };
  for (const input of Object.values(examples))
    saveExperiment(storage, "test", experiment(input, "scene-1"));
  expect(historyRows(raw)).toHaveLength(3);
  for (const cell of historyRows(raw)) {
    expect(experiment(cell.command, cell.source).hash).toBe(cell.hash);
    expect(experiment(cell.command, "scene-2").hash).not.toBe(cell.hash);
  }
  expect(() => experiment("M3DRingProfile[1,1,8]", "scene-1")).toThrow();
  expect(historyRows(raw)).toHaveLength(3);
  expect(() => historyRows(raw.replace("M3DCubicStudy", "Run"))).toThrow();
  expect(() =>
    experiment(examples.ring, "scene-1", AbortSignal.abort()),
  ).toThrow();
});
