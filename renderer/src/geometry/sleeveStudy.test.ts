import { it, expect } from "vitest";
import { sleevePlan, defaultSleeve, type Sleeve } from "./sleeveStudy";
const cup: Sleeve = {
  ...defaultSleeve,
  section: "cup",
  sides: 4,
  apothem: 1,
  height: 3,
  wall: 0.25,
  radius: 4,
};
it("verifies square cup sides, floor, cavity and ring total", () => {
  const r = sleevePlan(cup, 0);
  if ("error" in r) throw Error(r.error);
  expect(r.area).toBeCloseTo(48.5, 9);
  expect(r.volume * 6).toBeCloseTo(34.875, 9);
  expect(r.bodies.length).toBe(6);
  expect(sleevePlan({ ...cup, radius: 1 }, 0)).toHaveProperty("error");
  expect(sleevePlan({ ...cup, wall: 1 }, 0)).toHaveProperty("error");
});
it.each(["solid", "sleeve", "cup"] as const)("checks analytic %s measurements", (section) => {
  const r = sleevePlan({ ...defaultSleeve, section }, 0);
  if ("error" in r) throw Error(r.error);
  expect(Math.abs(r.volumeError)).toBeLessThan(1e-5 * r.volume);
  expect(Math.abs(r.areaError)).toBeLessThan(1e-5 * r.area);
});
