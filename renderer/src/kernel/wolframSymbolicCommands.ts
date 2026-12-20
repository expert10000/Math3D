import { createLanguageSession, prepareNativeCurve, runLanguageCommand, probeSymbolic } from "@math3d/core";

export function symbolicFixture(
  kind: "definitions" | "sessionplots" | "derivatives" | "polynomials" | "reductions" | "rationals",
) {
  const grid = Array.from({ length: 9 }, (_, i) => (i - 4) / 2);
  const series: Record<string, number[]> = {};
  function samples(source: string, points = grid) {
    const value = runLanguageCommand(source);
    if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "Symbolic")
      throw Error("Expected symbolic result");
    return points.map((x) => probeSymbolic(value, x));
  }
  if (kind === "definitions" || kind === "sessionplots") {
    const session = createLanguageSession();
    session.run("f=x^3-3*x+1; d=D[f,x]; w=d /. x->2;");
    if (kind === "definitions") {
      function at(name: string, i: number) {
        const { value } = session.run(name + " /. x -> (" + (i - 4) + "/2)");
        if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "Symbolic")
          throw Error("Expected replacement");
        return probeSymbolic(value, 0);
      }
      series.original = grid.map((_, i) => at("f", i));
      session.run("f=x^2;");
      series.snapshot = grid.map((_, i) => at("d", i));
      series.redefined = grid.map((_, i) => at("f", i));
    } else {
      const { value, effects } = session.run('M3DSceneSet["box1","Width"->w];Plot[d,{x,-3,3}]', {
        expectedRevision: "fixture",
        currentRevision: "fixture",
      });
      if (
        !value ||
        typeof value !== "object" ||
        !("kind" in value) ||
        value.kind !== "Graphics" ||
        value.layers[0].kind !== "Plot"
      )
        throw Error("Expected Plot");
      const layer = value.layers[0],
        curve = prepareNativeCurve(layer),
        edit = effects[0];
      if (edit.kind !== "set" || edit.properties.width === undefined) throw Error("Expected width");
      series.values = grid.map((x) => curve.probe(x).point![1]);
      series.slopes = grid.map((x) => curve.probe(x).tangent![1]);
      series.boundsAndWidth = [layer.min, layer.max, edit.properties.width];
    }
  } else if (kind === "derivatives") {
    series.sine = samples("D[Sin[x],x]");
    series.chain = samples("D[Sin[x^2],x]");
    series.second = samples("D[x^4,{x,2}]");
    series.third = samples("D[x^5-3*x^3+x,{x,3}]");
    series.product = samples("D[x*Exp[x],x]");
  } else if (kind === "rationals") {
    const roots = grid.map((_, i) => {
      const v = runLanguageCommand("Rational[" + 2 * (i - 4) + ",6]");
      if (!v || typeof v !== "object" || !("kind" in v) || v.kind !== "Symbolic")
        throw Error("Expected rational");
      const root = v.expression.root;
      if (root.kind !== "integer" && root.kind !== "rational") throw Error("Expected an exact integer pair");
      return root;
    });
    series.numerator = roots.map((r) => Number(r.kind === "integer" ? r.value : r.numerator));
    series.denominator = roots.map((r) => Number(r.kind === "integer" ? 1 : r.denominator));
    series.sum = grid.flatMap((_, i) => samples("Rational[" + 2 * (i - 4) + ",6]+1/6", [0]));
  } else if (kind === "reductions") {
    series.factor = samples("Factor[3/2*(x-1)^2*(x+2)]");
    series.identity = samples("Simplify[Sin[x]^2+Cos[x]^2]");
    series.absolute = samples("Simplify[Sqrt[x^2]]");
  } else {
    series.expanded = samples("Expand[(x+1)^3*(x-2)]");
    series.primitive = samples("Integrate[x^2-3*x+1,x]");
    series.definite = grid.flatMap((_, i) => samples("Integrate[x^2-3*x+1,{x,1," + (i - 4) + "/2}]", [0]));
  }
  return { version: 1, fixture: "symbolic/" + kind, basis: ["x"], digits: 15, grid, series };
}
