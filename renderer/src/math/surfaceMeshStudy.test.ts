import { it, expect, vi } from "vitest";
import {
  createLanguageSession,
  planLanguage,
  surfaceMeshExamples,
  surfaceMeshStudy,
  runLanguageCommand,
} from "@math3d/core";

it("N103 welds sphere poles and seam and converges to closed area and volume", () => {
  const { levels, report } = surfaceMeshStudy(surfaceMeshExamples[0]);
  expect(report.common).toBe(28); // Coarse equatorial vertices fail the estimator identity check.
  for (const [i, l] of levels.entries()) {
    const n = l.side - 1;
    expect(l.positions.length / 3).toBe(2 + n * (n - 1));
    expect(l.indices.length / 3).toBe(2 * n * (n - 1));
    expect(l.cells[0].status).toBe("pole");
    expect(l.cells[n * l.side + 1].vertex).toBe(l.cells[1].vertex);
    expect(l.cells[n / 2].K).toBeCloseTo(0.25);
    expect(l.cells[n / 4].meshH).toBeCloseTo(-0.5, 1);
    if (i) {
      expect(l.area).toBeGreaterThan(levels[i - 1].area);
      expect(l.volume!).toBeGreaterThan(levels[i - 1].volume!);
    }
    expect(l.area).toBeLessThan(16 * Math.PI);
    expect(l.volume!).toBeLessThan((32 * Math.PI) / 3);
  }
  expect(report.summary[2].rmseK).toBeLessThan(report.summary[0].rmseK);
});
it("N104 keeps both cylinder rims open and compares signed mean curvature", () => {
  const { levels, report } = surfaceMeshStudy(surfaceMeshExamples[1]);
  const l = levels[2];
  expect(l.cells[0].status).toBe("boundary");
  expect(l.cells[1].meshK).toBeCloseTo(0, 4);
  expect(l.cells[1].meshH).toBeCloseTo(-0.5, 3);
  expect(l.volume).toBeNull();
  expect(l.area / report.reference.area!).toBeCloseTo(1, 2);
});
it("N105 aligns negative saddle K and excludes the open edges", () => {
  const { levels } = surfaceMeshStudy(surfaceMeshExamples[2]);
  const middle = levels[2].cells[544];
  expect(middle.K).toBeCloseTo(-1);
  expect(middle.meshK).toBeCloseTo(-1, 2);
  expect(middle.meshH).toBeCloseTo(0, 4);
  expect(levels[2].cells[10].meshK).toBeNull();
});
it("N106 runs custom charts via the language, rejects bad resolutions, singular charts and cancellation", () => {
  expect(runLanguageCommand(surfaceMeshExamples[3])).toMatchObject({
    kind: "Scientific",
    data: { kind: "chart", common: 49, closed: false },
  });
  const plane = surfaceMeshStudy("M3DSurfaceMeshStudy[Plot3D[0,{x,0,1},{y,0,1}],17]");
  expect(plane.report.summary[1]).toMatchObject({ area: 1, volume: null, faces: 512 });
  for (const s of [
    "Sphere[-1],17",
    "Sphere[2],100",
    "Cylinder[2,3],9",
    "ParametricPlot3D[{u,u,u},{u,0,1},{v,0,1}],9",
  ])
    expect(() => runLanguageCommand("M3DSurfaceMeshStudy[" + s + "]")).toThrow();
  expect(() => surfaceMeshStudy(surfaceMeshExamples[0], AbortSignal.abort())).toThrow(/cancelled/);
});

it.each(surfaceMeshExamples)("plans the full Kernel Lab example %s and executes its coarse level", (command) => {
  expect(planLanguage(command)).toMatchObject({ status: "ready", diagnostics: [] });
  // The convergence cases above exercise the full grids. Dispatch only the
  // coarse level here so this routing test does not depend on runner load.
  const coarse = command.replace(/,33\]$/, ",9]");
  expect(createLanguageSession().run(coarse).value).toMatchObject({
    kind: "Scientific",
    head: "M3DSurfaceMeshStudy",
    data: { summary: [{ side: 9 }] },
    evidence: { alignment: "same-parameter-vertex", mesh: "float32" },
  });
});

it("rejects invalid Kernel Lab surface examples", () => {
  for (const bad of [
    "M3DSaddle[1]",
    "M3DSurfaceMeshStudy[M3DSaddle[1,2],9]",
    "M3DSurfaceMeshStudy[M3DSaddle[Run[1]],9]",
  ])
    expect(() => createLanguageSession().run(bad)).toThrow();
});

it("rejects a surface result past the default session deadline", () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  try {
    expect(() => createLanguageSession().run("M3DSurfaceMeshStudy[Sphere[2],9]", {
      onDispatch: () => { clock.mockReturnValue(1001); },
    })).toThrow(/LANG010.*elapsed time limit/);
  } finally {
    clock.mockRestore();
  }
});
