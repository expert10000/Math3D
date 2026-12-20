import {
  analyzeCurveDifferentialGeometry,
  prepareNativeCurve,
  runGraphCommand,
  type Curve3D,
} from "@math3d/core";
export function curveReference() {
  const grid = [0.0001, 0.2, 0.5, 0.8, 0.9999],
    parameters = grid.map((u) => u * 2 * Math.PI);
  function field(pitch: number) {
    const c: Curve3D = {
      id: "helix",
      name: "helix",
      dimension: 3,
      kind: "parametric",
      domain: { tMin: 0, tMax: 2 * Math.PI },
      eval: (t) => ({ x: Math.cos(t), y: Math.sin(t), z: pitch * t }),
      derivative: (t) => ({ x: -Math.sin(t), y: Math.cos(t), z: pitch }),
      secondDerivative: (t) => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
      thirdDerivative: (t) => ({ x: Math.sin(t), y: -Math.cos(t), z: 0 }),
    };
    return analyzeCurveDifferentialGeometry(c, { parameters, method: "exact" }).points;
  }
  function prepare(s: string) {
    const layer = runGraphCommand("ParametricPlot[" + s + ",{t,-2,7}]").layers[0];
    if (!("expressions" in layer)) throw Error("Expected parameterization");
    return prepareNativeCurve(layer);
  }
  const node = prepare("{t^2-1,t*(t^2-1)}"),
    cusp = prepare("{t^2,t^3}"),
    double = prepare("{Cos[2*t],Sin[2*t]}");
  const right = field(0.5),
    left = field(-0.5);
  const checked = (x: number | null | undefined) => {
    if (x == null || !Number.isFinite(x)) throw Error("Unavailable fixture");
    return x;
  };
  const series: Record<string, number[]> = {
    circleK: field(0).map((p) => checked(p.curvature)),
    rightK: right.map((p) => checked(p.curvature)),
    leftK: left.map((p) => checked(p.curvature)),
    rightTorsion: right.map((p) => checked(p.torsion)),
    leftTorsion: left.map((p) => checked(p.torsion)),
    cuspVelocity: [...cusp.probe(0).tangent!],
    nodeVisits: [-1, 1].flatMap((t) => {
      const p = node.probe(t);
      return [...p.point!, ...p.tangent!];
    }),
    doubleLength: [
      Array.from(
        { length: 128 },
        (_, i) => (Math.hypot(...double.probe(((i + 0.5) * Math.PI) / 64).tangent!) * Math.PI) / 64,
      ).reduce((a, b) => a + b, 0),
    ],
  };
  return { version: 1, fixture: "regular-and-singular/1", digits: 40, basis: ["x", "y", "z"], grid, series };
}
