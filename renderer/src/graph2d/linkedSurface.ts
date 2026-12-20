import {
  prepareNativeSurface,
  runSurfaceCommand,
  surfaceExamples,
} from "@math3d/core";
export const plots = [
  "Plot3D[x^2-y^2,{x,-2,2},{y,-2,2}]",
  "Plot3D[x^2+y^2,{x,-2,2},{y,-2,2}]",
  surfaceExamples[0],
];
export type XYZ = readonly number[];
export function makeSurface(command: string) {
  const plot = runSurfaceCommand(command);
  if (typeof plot === "number" || Array.isArray(plot))
    throw Error("Enter Plot3D or ParametricPlot3D");
  const evaluator = prepareNativeSurface(plot.document);
  const grid = evaluator.sample(21);
  if (!grid.faces.length) throw Error("No drawable surface cells");
  return {
    grid,
    evaluator,
    source: plot.document.identity.structuralHash,
    paraboloid: command.replace(/\s/g, "") === plots[1],
  };
}
export type Surface = ReturnType<typeof makeSurface>;
export function camera(grid: Surface["grid"], yaw: number) {
  const theta = (yaw * Math.PI) / 180,
    c = Math.cos(theta),
    s = Math.sin(theta);
  const rotate = ([x, y, z]: XYZ) => [
    c * x - s * y,
    0.48 * (s * x + c * y) - 0.877 * z,
    0.877 * (s * x + c * y) + 0.48 * z,
  ];
  const list = grid.points.flatMap((p) =>
    p.position ? [rotate(p.position)] : [],
  );
  const bounds = [0, 1].map((i) => [
    Math.min(...list.map((p) => p[i])),
    Math.max(...list.map((p) => p[i])),
  ]);
  const scale = Math.max(...bounds.map(([a, b]) => b - a), 1e-12) / 180;
  function project(p: XYZ) {
    const [x, y, z] = rotate(p);
    return [
      120 + (x - (bounds[0][0] + bounds[0][1]) / 2) / scale,
      100 + (y - (bounds[1][0] + bounds[1][1]) / 2) / scale,
      z,
    ];
  }
  const faces = grid.faces
    .map((f) => {
      const pts = f.map((i) => project(grid.points[i].position!));
      const z = pts.reduce((a, p) => a + p[2], 0) / 4;
      const a = pts[0],
        b = pts[1],
        d = pts[3];
      const area =
        (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
      return {
        id: f[0],
        z,
        shade: Math.min(1, Math.abs(area) / 65),
        points: pts.map((p) => p.slice(0, 2).join(",")).join(" "),
      };
    })
    .sort((a, b) => a.z - b.z);
  return { project, faces };
}

// Restrict the exact classification to the known real graph and an
// inscribed level circle. Arbitrary charts need an intersection solver.
export function horizontalSection(model: Surface, height: number) {
  if (!model.paraboloid) return null;
  if (!Number.isFinite(height) || height > 4)
    throw Error("Choose a level at most 4 for this bounded patch");
  const radius = height >= 0 ? Math.sqrt(height) : null;
  const points = Array.from(
    { length: radius === null ? 0 : radius === 0 ? 1 : 96 },
    (_, i) => {
      const t = (i * Math.PI) / 48;
      return [radius! * Math.cos(t), radius! * Math.sin(t), height] as const;
    },
  );
  return { radius, points };
}
