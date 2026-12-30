import { expect, it } from "vitest";
import { createRHManifest, defaultRHStudy, evaluateRHStudy } from "@math3d/core";
import { receiveRHField } from "./rhFieldReceiver";

function fixture() {
  const base = defaultRHStudy("RH-S08");
  const state = { ...base, sigma: "0/2", t: "0/3", field: { ...base.field!, expression: "1/z",
    centerRe: 0, centerIm: 0, width: 4, height: 4, size: 33 as const } };
  const result = evaluateRHStudy(state);
  return { grid: result.field!, state, probe: result.probe!.sample, method: result.method,
    manifest: createRHManifest(state) };
}

it("receives the original masked lattice and preserves exact coordinate literals", () => {
  const delivery = fixture();
  const receiver = receiveRHField(delivery);
  expect(delivery.grid.masked).toBe(1);
  expect(delivery.grid.cells.find(cell => cell.coordinate.re === 0 && cell.coordinate.im === 0)?.sample.status)
    .not.toBe("ok");
  expect(receiver.restore(receiver.initial, delivery.state.field, true))
    .toMatchObject({ sigma: "0/2", t: "0/3", surfaceVisible: true });
  expect(receiver.restore({ re: 0.125, im: 0 }, delivery.state.field, false))
    .toMatchObject({ sigma: "0.125", t: "0/3" });
});

it("rejects a changed checkpoint, misordered lattice or corrupt mask count", () => {
  const delivery = fixture();
  const cells = [...delivery.grid.cells];
  [cells[0], cells[1]] = [cells[1]!, cells[0]!];
  expect(() => receiveRHField({ ...delivery, state: { ...delivery.state, t: "1" } })).toThrow(/checkpoint/);
  expect(() => receiveRHField({ ...delivery, grid: { ...delivery.grid, cells } })).toThrow(/lattice/);
  expect(() => receiveRHField({ ...delivery, grid: { ...delivery.grid, masked: 0 } })).toThrow(/mask/);
});
