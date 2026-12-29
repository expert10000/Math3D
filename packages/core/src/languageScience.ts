import { planeCommands, planeCommand } from "./planeCommands";
import { qualifyClosedMeshVolume } from "./closedMesh";
import { ringSliceStudy } from "./ringSlices";
import * as sections from "./sectionAnalysis";
import * as journeys from "./journeyStudies";
import { torusMeshStudy } from "./torusMeshStudy";
import { torusSweep } from "./languageSweep";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { parseMathematicalExpression, formatMathematicalExpression } from "./mathematicalParser";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { simplifyMathematicalExpression } from "./mathematicalSimplification";
import { triangleHomology } from "./languageTopology";
import { euclideanBigIntGcd } from "./mathematicalIntegerPrimitives";
import { sampleQubit, assessTomography } from "./qubitTomography";
import { samplePair, assessPair, pairSettings } from "./pairTomography";
import { applyQubitChannel, measureQubit } from "./quantumChannels";
import { shotStream } from "./qubitTools";
import { densityFromState, reduceDensity } from "./quantumDensity";
import { evolveSpectralState } from "./spectralDynamics";
import { hermitianSpectrum, spectralExponential } from "./spectralDynamics";
import { parseLanguage } from "./languageParser";
import type { ScientificValue } from "./languageValues";
import { runNumericCommand } from "./nativeNumericCommands";
function invalidEntry(): never {
  throw Error("Non-scalar matrix entry");
}
export const scienceCommands = new Map<string, [string, string, number, string]>([
  ["M3DJacobian", ["f,g,x0,y0", "x*y,x^2+y^2,2,1", 4, "Real XY map at a regular evaluation point"]],
  ["M3DHessian", ["f,x0,y0", "x^2-y^2,0,0", 3, "XY gradient, Hessian, stationary test and tangent plane"]],
  ["M3DDirectionalDerivative", ["f,x0,y0,dx,dy", "x*y,2,1,3,4", 5, "Derivative along a normalized XY direction"]],
  ["M3DContinuation", ["F,x0,y0,step,n", "y-x^2,-1,1,0.05,60", 5, "F(x,y)=0, y parameter, 1 to 512 steps"]],
  ["M3DRingContinuation", ["R,r,n", "3,1,64", 3, "Ring continuation through both height folds"]],
  ["M3DSurfaceIntersection", ["f,g,bound,n", "x^2+y^2,1,2,24", 4, "z=f and z=g in a symmetric square, 4 to 96 cells"]],
  ["M3DRingSection", ["R,r,h", "3,1,0.6", 3, "Horizontal plane through a ring torus"]],
  ["M3DConvergenceStudy", ["R,r,h", "3,1,0.6", 3, "Ring section errors at five polygon resolutions"]],
  ["M3DMeshSection", ["R,r,h", "3,1,0.6", 3, "Ring mesh plane contours and annulus convergence for 8 to 64 segments per axis"]],
  ...planeCommands,
  // examples
  ["M3DCubicStudy", ["a,b,x,y", "-1,0,1,0", 4, "Exact bounded integers for a real plane cubic"]],
  ["M3DRotationStudy", ["radius,orientation,n", "2,1,64", 3, "Circle in the XY plane, F=(-y,x,0), orientation ±1"]],
  ["M3DRingProfile", ["R,r,n", "3,1,32", 3, "Outward torus meridian, fundamental forms and matched discrete curvature"]],
  ["M3DTorusMeshStudy", ["R,r,n", "3,1,16", 3, "Atlas ring torus, R/r ≤ 100, n = 8, 16, 32 or 64 per axis"]],
  ["M3DTorusSweep", ["minR,maxR,r,count", "1,4,1,7", 4, "Linear major radii, 2–256 rows, length units"]],
  ...["Grad", "Div", "Curl", "Laplacian"].map((head): [string, [string, string, number, string]] => [
    head,
    [
      "field,{x,y,z}",
      (
        { Grad: "x^2+y^2+z^2", Div: "{x,y,z}", Curl: "{-y,x,0}", Laplacian: "x^2+y^2+z^2" } as Record<
          string,
          string
        >
      )[head] + ",{x,y,z}",
      2,
      "Exact integer polynomials in Cartesian x, y, z",
    ],
  ]),
  ...["M3DHomology", "M3DBettiNumbers", "M3DEulerCharacteristic"].map(
    (head): [string, [string, string, number, string]] => [
      head,
      [
        "triangles",
        "{{0,1,2},{0,1,3},{0,2,3},{1,2,3}}",
        1,
        "Exact finite closed triangle complexes over Z/2Z",
      ],
    ],
  ),
  ["GCD", ["a,b", "84,30", 2, "Exact signed integer literals up to 64 digits"]],
  ["LCM", ["a,b", "84,30", 2, "Exact signed integer literals up to 64 digits"]],
  [
    "M3DQubitTomography",
    ["rho,shots,seed", "M3DDensityMatrix[{1,0}],256,42", 3, "Simulate X Y Z on qubit 0, 95% confidence"],
  ],
  [
    "M3DPairTomography",
    [
      "rho,shots,seed",
      "M3DDensityMatrix[{1/Sqrt[2],0,0,1/Sqrt[2]}],256,42",
      3,
      "Nine Pauli settings on qubits 0 and 1, 95% confidence",
    ],
  ],
  [
    "M3DQubitChannel",
    [
      "rho,model,p,target",
      "M3DDensityMatrix[{1,0}],3,1/2,0",
      4,
      "1 relaxation, 2 dephasing, 3 depolarization, zero-based target",
    ],
  ],
  [
    "M3DMeasure",
    [
      "rho,axis,target,shots,seed",
      "M3DDensityMatrix[{1,0}],1,0,100,42",
      5,
      "Pauli 1–3, zero-based target, 1–100000 shots",
    ],
  ],
  ["M3DDensityMatrix", ["state", "{1,0}", 1, "Unit vector, real or complex pairs, dimension 1–16"]],
  [
    "M3DPartialTrace",
    [
      "rho,dA,keep",
      "M3DDensityMatrix[{1/Sqrt[2],0,0,1/Sqrt[2]}],2,1",
      3,
      "Bipartite density, keep 1 for A or 2 for B",
    ],
  ],
  [
    "M3DEvolveState",
    ["H,state,time", "PauliMatrix[1],{1,0},Pi/2", 3, "Hermitian Hamiltonian, positive time, hbar=1"],
  ],
  ["Eigensystem", ["H", "{{2,1},{1,2}}", 1, "Hermitian matrices, descending absolute eigenvalue"]],
  ["Eigenvectors", ["H", "PauliMatrix[2]", 1, "Hermitian matrices, eigenvectors in rows"]],
  ["MatrixExp", ["H", "DiagonalMatrix[{0,1}]", 1, "Hermitian, maximum absolute row sum 64"]],
]);
export function scienceCommand(source: string, signal?: AbortSignal): ScientificValue {
  const parsed = parseLanguage(source),
    n = parsed.root.args[0],
    head = n.text,
    spec = scienceCommands.get(head);
  if (!spec || n.kind !== "call" || parsed.root.args.length !== 1 || spec[2] !== n.args.length)
    throw Error("Invalid scientific signature");
  if (signal?.aborted) throw Error("LANG010 Cancelled");
  const raw = (i: number) => source.slice(n.args[i].span.start, n.args[i].span.end);
  const arg = (i: number) => {
    const v = runNumericCommand(raw(i));
    return Array.isArray(v)
      ? v.map((r) =>
          Array.isArray(r)
            ? r.map((x) => (typeof x === "number" ? x : "complex" in x ? x.complex : invalidEntry()))
            : r,
        )
      : v;
  };
  const num = (i: number) => {
    const v = arg(i);
    if (typeof v !== "number" || !Number.isFinite(v)) throw Error("Expected finite scalar");
    return v;
  };
  function result(
    data: unknown,
    evidence: Record<string, unknown> = {},
    precision: "exact" | "binary64" = "binary64",
  ): ScientificValue {
    return {
      kind: "Scientific",
      head,
      precision,
      display: JSON.stringify(data),
      data,
      evidence: {
        source,
        method: head + "/1",
        domain: spec![3],
        ...(precision === "binary64" ? { complexEncoding: "[real,imaginary] for complex entries" } : {}),
        ...evidence,
      },
    };
  }
  if (planeCommands.has(head)) {
    const data = planeCommand(source, signal);
    if(head==="M3DMeshTopology" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:"Indexed triangulation over Z/2Z, unused vertices excluded, genus only on orientable manifolds."},"exact");
    if(head==="M3DMeshCurvature" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:"Barycentric area, interior Gaussian and mean magnitude, boundary turning in radians."});
    if (head === "M3DMeshFaceCurvature" && data && typeof data === "object" && "qualification" in data)
      return result(data, { qualification: data.qualification, convention: planeCommands.get(head)![3] });
    if(head==="M3DMeshPath" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(head==="M3DMeshFaceStations" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(head==="M3DMeshHarmonic" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(head==="M3DMeshDistance" && data && typeof data==="object" && "method" in data && "qualification" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3],qualification:data.qualification});
    if(head==="M3DMeshContour" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(head==="M3DMeshAreaProfile" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(["M3DMeshSplit","M3DMeshMirror","M3DMeshExtract","M3DMeshBands"].includes(head) && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:planeCommands.get(head)![3]});
    if(head==="M3DMeshHeat" && data && typeof data==="object" && "method" in data)
      return result(data,{method:data.method,convention:"Mass-normalized cotangent eigenmodes and unit heat impulse with zero normal flux."});
    if (head === "M3DSolidBoolean" && typeof data === "object" && data && "sources" in data && "operation" in data)
      return result(data, {method:data.method, status:data.status, convention:"regularized material interiors, zero-based operand face IDs and rounded output"});
    if (head === "M3DSolidValidity" && typeof data === "object" && data && "exactVolume" in data)
      return result(data, {method:data.method, status:data.status, convention:"exact binary64 input, outward material, inward cavity, volume in cubic units"});
    if (head === "M3DMeshDiagnostics" && typeof data === "object" && data !== null && "predicateMethod" in data) {
      return result(data, {
        method: data.method, strategy: data.strategy, predicateMethod: data.predicateMethod,
        convention: "zero-based faces and components, bounded search, no solid certification",
      });
    }
    if (head === "M3DClosedMeshVolume" && data && typeof data === "object" && "shell" in data && "method" in data && data.method === "oriented-shell-midpoint/1")
      return result(data, { method: data.method, qualification: qualifyClosedMeshVolume(data),
        convention: "unit normal, offset relative to mesh origin; zero-based indices; self-intersections not checked" });
    return { ...result(data, head === "M3DMeshGeometry" ? { convention: "zero-based faces; bounded nonadjacent numerical search; no solid certification" } : { segments: 32, convention: "unit normal, signed distance" }),
      ...(Array.isArray(data) ? { display: data.length + (head==="M3DSectionSweep" ? " plane samples" : " contour paths") } : {}) };
  }
  switch (head) {
    // handlers
    case "M3DJacobian": return result(sections.jacobianXY(raw(0),raw(1),num(2),num(3)));
    case "M3DHessian": return result(sections.inspectXY(raw(0),num(1),num(2)));
    case "M3DDirectionalDerivative": return result(sections.inspectXY(raw(0),num(1),num(2),num(3),num(4)));
    case "M3DRingSection": return result(sections.ringSection(num(0),num(1),num(2)));
    case "M3DConvergenceStudy": return result(sections.sectionConvergence(num(0),num(1),num(2),signal));
    case "M3DMeshSection": return result(ringSliceStudy(num(0),num(1),num(2),signal));
    case "M3DSurfaceIntersection": {
      const data=sections.traceSections(raw(0),raw(1),num(2),num(3),signal);
      return {...result(data,{method:data.method}),display:data.segments.length+" segments · max endpoint residual "+data.maxResidual};
    }
    case "M3DContinuation":
    case "M3DRingContinuation": {
      const data=head==="M3DContinuation"?sections.continueEquation(raw(0),num(1),num(2),num(3),num(4),signal):sections.continueRing(num(0),num(1),num(2),signal);
      return {...result(data,{method:data.method}),display:data.samples.length+" samples · "+data.folds.length+" folds · residual "+data.maxResidual};
    }
    case "M3DCubicStudy": {
      const integer = (i:number) => { if(!/^[+-]?\d+$/.test(raw(i).trim())) throw Error("Expected integer literals"); return num(i); }; const data = journeys.cubicStudy(integer(0),integer(1),integer(2),integer(3)); return { ...result(data, {}, "exact"), display: data.classification + " · Δ = " + data.discriminant + " · residual = " + data.residual };
    }
    case "M3DRotationStudy": {
      const data = journeys.rotationStudy(num(0), num(1), num(2), signal); return { ...result(data, { method: data.method }), display: "Div = 0 · Curl = {0,0,2} · circulation ≈ " + data.circulation.toPrecision(7) };
    }
    case "M3DRingProfile": {
      const data = journeys.ringProfile(num(0), num(1), num(2), signal); return { ...result(data, { method: data.method }), display: "Ring · max |ΔK| ≈ " + data.maxError.toPrecision(5) };
    }
    case "M3DTorusMeshStudy": {
      const study = torusMeshStudy(num(0), num(1), num(2), signal);
      const last = study.levels[study.levels.length - 1];
      return {
        ...result(study, {
          method: "periodic triangles / barycentric area / oriented volume / angle defect",
          coordinates: "binary32",
          units: { area: "u^2", volume: "u^3", curvature: "u^-2" },
        }),
        display: last.faces + " triangles · χ = " + last.chi + " · area ≈ " + last.area.toPrecision(7) +
          " · volume ≈ " + last.volume.toPrecision(7),
      };
    }
    case "M3DTorusSweep": {
      const data = torusSweep(num(0), num(1), num(2), num(3), signal);
      return {
        ...result(data, {
          status: data.status,
          units: data.units,
          completed: data.rows.length,
          total: data.total,
          method: "analytic ring torus/1",
        }),
        display:
          data.rows.length +
          "/" +
          data.total +
          " · " +
          data.status +
          " · " +
          data.rows.filter((r) => r.valid).length +
          " valid",
      };
    }
    case "Grad":
    case "Div":
    case "Curl":
    case "Laplacian": {
      const vars = ["x", "y", "z"],
        symbols = vars.map((id) => ({ id, name: id })),
        vector = head === "Div" || head === "Curl";
      if (
        raw(1).replace(/\s/g, "") !== "{x,y,z}" ||
        (vector && (n.args[0].kind !== "list" || n.args[0].args.length !== 3))
      )
        throw Error("Use Cartesian x,y,z");
      const parse = (s: string) => {
        const a = parseMathematicalExpression(s, symbols);
        if (!a.ok) throw Error("Unsupported polynomial");
        return a.ast;
      };
      const fields = (vector ? n.args[0].args : [n.args[0]]).map((node) => {
        const s = source.slice(node.span.start, node.span.end);
        if (!/^[xyz0-9+*^()\s-]+$/.test(s) || /\^\s*[^0-9\s]/.test(s)) throw Error("Use integer polynomials");
        return parse(s);
      });
      const d = (f: number, i: number, order = 1) => {
        const a = differentiateMathematicalExpression(fields[f], vars[i], {
          order,
          simplify: true,
          context: createMathematicalAssumptions(
            fields[f],
            vars.map((symbolId) => ({ kind: "domain", symbolId, domain: "real" })),
          ),
        });
        if (a.status !== "value" || !a.derivative) throw Error("Derivative outside supported domain");
        return formatMathematicalExpression(a.derivative);
      };
      const simple = (s: string) =>
        formatMathematicalExpression(simplifyMathematicalExpression(parse(s)).expression);
      const data =
        head === "Grad"
          ? vars.map((_, i) => d(0, i))
          : head === "Curl"
            ? vars.map((_, i) => {
                const j = (i + 1) % 3,
                  k = (i + 2) % 3;
                return simple("(" + d(k, j) + ")-(" + d(j, k) + ")");
              })
            : simple(vars.map((_, i) => "(" + (vector ? d(i, i) : d(0, i, 2)) + ")").join("+"));
      return {
        ...result(data, { coordinates: vars }, "exact"),
        display: Array.isArray(data) ? "{" + data.join(",") + "}" : data,
      };
    }
    case "M3DHomology":
    case "M3DBettiNumbers":
    case "M3DEulerCharacteristic": {
      const { value, source: revision } = triangleHomology(n.args[0]);
      const [v, e, f] = value.chainDimensions;
      return result(
        head === "M3DHomology" ? value : head === "M3DBettiNumbers" ? value.bettiNumbers : v - e + f,
        { revision, field: "Z/2Z", boundaryRanks: value.boundaryRanks, integerTorsion: "unavailable" },
        "exact",
      );
    }
    case "GCD":
    case "LCM": {
      const [a, b] = [0, 1].map((i) => {
        const s = raw(i);
        if (!/^[+-]?\d{1,64}$/.test(s)) throw Error("Expected bounded integers");
        return BigInt(s.replace(/^[-+]/, ""));
      });
      const g = euclideanBigIntGcd(a, b),
        value = head === "GCD" ? g : g ? (a / g) * b : 0n;
      return {
        ...result(String(value), { parent: "Integers", gcd: String(g) }, "exact"),
        display: String(value),
      };
    }
    case "M3DQubitTomography":
    case "M3DPairTomography": {
      const rho = arg(0),
        shots = num(1),
        seed = num(2);
      if (head === "M3DQubitTomography") {
        const { counts } = sampleQubit(rho, 0, shots, seed),
          { fit, intervals, bound } = assessTomography(counts);
        return result(
          { counts, vector: fit.vector, intervals },
          { shots, seed, confidence: 0.95, bound, correction: fit.correction },
        );
      }
      const { counts } = samplePair(rho, 0, 1, shots, seed),
        { fit, widths, radius } = assessPair(counts);
      return result(
        { counts, moments: fit.fitted, rawMoments: fit.raw, density: fit.state.matrix },
        { shots, seed, settings: pairSettings, confidence: 0.95, widths, radius, correction: fit.correction },
      );
    }
    case "M3DQubitChannel": {
      const channel = (["relaxation", "dephasing", "depolarization"] as const)[num(1) - 1];
      if (!channel) throw Error("Select model 1–3");
      const { output, ...checks } = applyQubitChannel(arg(0), channel, num(2), num(3));
      return result(output.matrix, { ...checks, trace: output.trace, purity: output.purity });
    }
    case "M3DMeasure": {
      const axis = (["X", "Y", "Z"] as const)[num(1) - 1],
        shots = num(3),
        seed = num(4),
        random = shotStream(seed);
      if (!axis || !Number.isInteger(shots) || shots < 1 || shots > 100000)
        throw Error("Invalid axis or shot count");
      const { outcomes, expectation, target } = measureQubit(arg(0), axis, num(2)),
        probabilities = outcomes.map((o) => o.probability);
      let plus = 0;
      for (let i = 0; i < shots; i++) if (random() < probabilities[0]) plus++;
      return result(
        { probabilities, expectation, simulated: { plus, minus: shots - plus } },
        { axis, target, seed, shots, order: "+1, -1" },
      );
    }
    case "M3DDensityMatrix": {
      const { matrix, trace, purity, residual } = densityFromState(arg(0));
      return result(matrix, {
        trace,
        purity,
        residual,
        dimension: matrix.length,
        basis: "computational, most significant factor first",
      });
    }
    case "M3DPartialTrace": {
      const { a, b, dA, dB } = reduceDensity(arg(0), num(1)),
        keep = num(2);
      if (keep !== 1 && keep !== 2) throw Error("Keep subsystem 1 or 2");
      const { matrix, purity, trace } = keep === 1 ? a : b;
      return result(matrix, { dA, dB, keep, purity, trace, basis: "a*dB+b" });
    }
    case "M3DEvolveState": {
      const { samples, ...checks } = evolveSpectralState(arg(0), arg(1), num(2), 17);
      return result(samples.at(-1), checks);
    }
    case "Eigensystem":
    case "Eigenvectors": {
      const s = hermitianSpectrum(arg(0)),
        order = s.values.map((_, i) => i).sort((a, b) => Math.abs(s.values[b]) - Math.abs(s.values[a]));
      const values = order.map((i) => s.values[i]),
        vectors = order.map((i) => s.vectors.map((row) => row[i]));
      return result(head === "Eigenvectors" ? vectors : [values, vectors], {
        residual: s.residual,
        orthogonality: s.orthogonality,
        ordering: "descending absolute eigenvalue, basis within a repeated eigenspace is arbitrary",
      });
    }
    case "MatrixExp": {
      const e = spectralExponential(arg(0), 1);
      return result(e.matrix, { relativeError: e.relativeError, squarings: e.squarings });
    }
    default:
      throw Error("Unsupported scientific operation");
  }
}
