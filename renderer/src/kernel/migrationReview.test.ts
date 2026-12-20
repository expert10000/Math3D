import { it, expect } from "vitest";
import { reviewMigration, type MigrationContext } from "./migrationReview";
import { createGeometryObject } from "../geometry/proceduralObjects";
it("invalidates both independent previews after another editor changes Geometry", () => {
  const context: MigrationContext = {
    kind: "scene",
    owner: {
      objects: [createGeometryObject("box", "b")],
      locked: new Set(),
      datasets: [],
      selectedObjectId: null,
    },
  };
  const a = "set b width=2",
    b = "hide b";
  const x = reviewMigration(a, context),
    y = reviewMigration(b, context);
  expect(x.strictExport(a, x.plan.draft, context)).toContain('"Width"->2');
  expect(() => y.strictExport(b, "M3DSceneClear[]", context)).toThrow(/edited/);
  context.owner.objects[0].visible = false;
  expect(() => x.strictExport(a, x.plan.draft, context)).toThrow(/LANG008/);
  expect(() => y.strictExport(b, y.plan.draft, context)).toThrow(/LANG008/);
});
it("blocks a partial conversion even when the remaining commands are valid", () => {
  const text = "let f = x^3\nq = quadrature f";
  const ctx: MigrationContext = { kind: "journey", options: {}, blocked: false };
  const result = reviewMigration(text, ctx);
  expect(result.plan.draft).toContain("x^3");
  expect(() => result.strictExport(text, result.plan.draft, ctx)).toThrow(/losses/);
  expect(result.plan.original.source).toBe(text);
});
