const periodicPoint = (x: number, y: number) => "v" + (x % 3) + (y % 3);
const grid = Array.from({ length: 9 }, (_, index) => [Math.floor(index / 3), index % 3] as const);

export const cupProductTorus = {
  kind: "simplicial" as const,
  name: "Periodic triangulated torus",
  vertices: grid.map(([x, y]) => periodicPoint(x, y)).join(" "),
  edges: "",
  faces: grid.flatMap(([x, y]) => [
    [periodicPoint(x, y), periodicPoint(x + 1, y), periodicPoint(x + 1, y + 1)].join(" "),
    [periodicPoint(x, y), periodicPoint(x + 1, y + 1), periodicPoint(x, y + 1)].join(" "),
  ]).join("\n"),
};

export const cupProductWedge = {
  kind: "simplicial" as const,
  name: "Sphere with two circles attached at a vertex",
  vertices: "v0 v1 v2 v3 v4 v5 v6 v7",
  edges: "v0 v4\nv4 v5\nv5 v0\nv0 v6\nv6 v7\nv7 v0",
  faces: "v0 v1 v2\nv0 v1 v3\nv0 v2 v3\nv1 v2 v3",
};
