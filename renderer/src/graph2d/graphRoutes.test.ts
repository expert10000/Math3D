import { it, expect } from "vitest";
import { graphRoutes, graphMode } from "./GraphMode";
it("GUX-03 checks capabilities before closing work and prefers a 2D plane", () => {
  const events: string[] = [];
  const host = {
    twoDimensionalOnly: true,
    scientificImportAvailable: true,
    hasPlane: false,
    fieldOpen: false,
    scienceLab: null,
    dataOpen: false,
    close: () => events.push("close"),
    data: () => events.push("data"),
    lab: (id: string) => events.push(id),
    explorer: () => events.push("3d"),
    plane: () => events.push("plane"),
  };
  const { routeMode } = graphRoutes(host);
  expect(routeMode("Fields")).toMatch(/source/);
  expect(routeMode("3D Graph")).toMatch(/WebGL/);
  expect(events).toEqual([]);
  graphRoutes({ ...host, hasPlane: true }).routeMode("Fields");
  graphRoutes({ ...host, twoDimensionalOnly: false }).routeMode("Fields");
  routeMode("Dynamics");
  routeMode("Complex");
  routeMode("Data");
  expect(events).toEqual([
    "close",
    "plane",
    "close",
    "3d",
    "close",
    "ode",
    "close",
    "complex",
    "close",
    "data",
  ]);
  expect(graphMode("?graphMode=Complex")).toBe("Complex");
  expect(graphMode("?graphMode=arbitrary")).toBe("2D Graph");
});
