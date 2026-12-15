import { createSurfaceDocument } from "@math3d/core";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { analysisResultKey } from "../analysis/resultStore";
import { restoredParametricSurfaceDefinition } from "../workspace/savedSurfaceDefinition";
import { SurfaceDocumentAdapter } from "./surfaceDocumentAdapter";
import { captureSurfaceEvaluatorSettings, graphSurfaceDomain } from "./liveSurfaceDefinition";
import { adaptSurfaceDefinition, resolveSurfaceRevision, surfaceAdapterFingerprint } from "./infrastructure";
import { wrapFlagsFor } from "../components/ParamSurfaceViewer";
import { evaluateSurfaceReportDifferential, representedNumericPreset } from "./surfaceReportDifferential";

const appSource = ts.createSourceFile("App.tsx", readFileSync(new URL("../App.tsx", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function appInitializer(name: string) {
  const visit = (node: ts.Node): ts.Expression | undefined => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) {
      return node.initializer;
    }
    return ts.forEachChild(node, visit);
  };
  const initializer = visit(appSource);
  if (!initializer) throw new Error(`Missing App initializer ${name}`);
  return initializer;
}

const compile = (source: string) => new Script(ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText);
const memo = appInitializer("activeCanonicalSurfaceDefinition");
if (!ts.isCallExpression(memo) || !ts.isArrayLiteralExpression(memo.arguments[1])) {
  throw new Error("Expected the canonical Surface memo and its dependency array");
}
const dependencies = memo.arguments[1];
const memoScript = compile(memo.getText(appSource));
const selectTorusScript = compile(`(${appInitializer("handlePickParamSurface").getText(appSource)})("torus")`);

/** Exercise the real memo boundary without mounting the entire multi-workspace application. */
function canonicalSurfaceRender() {
  const context: Record<string, any> = {};
  for (const dependency of dependencies.elements) context[dependency.getText(appSource).split(/[.?]/)[0]] = null;
  let previous: unknown[] | undefined, value: unknown;
  Object.assign(context, { adaptSurfaceDefinition, restoredParametricSurfaceDefinition, resolveSurfaceRevision, surfaceAdapterFingerprint, captureSurfaceEvaluatorSettings, graphSurfaceDomain,
    useMemo: (compute: () => unknown, next: unknown[]) => {
      if (!previous || next.some((entry, index) => !Object.is(entry, previous![index]))) { value = compute(); previous = next; }
      return value;
    },
    activeSavedSurfaceBinding: null, activeSavedSurfaceDocument: null, surfaceViewerKind: "param", paramSurfaceId: "rotationalGraph",
    activeGraphDomain: { xSpan: 2, ySpan: 3 }, activeWeierstrassDomain: { uMin: -1, uMax: 1, vMin: -1, vMax: 1 }, safeImplicitBakeBounds: {},
    activeParamDomain: { uMin: 0, uMax: 2 * Math.PI, vMin: -1, vMax: 1 }, paramResolution: 20,
    PARAM_SURFACES_META: [], WEIERSTRASS_PRESETS: [], wrapFlagsFor,
    paramSurfaceSourceKindFor: (id: string) => id === "torus" ? "parametric" : "constructed",
    rotationalProfileMode: "formula", rotationalProfileRExpr: "1", rotationalProfileZExpr: "v", rotationalProfilePointsText: "",
    rotationalAxisOrigin: { x: 0, y: 0, z: 0 }, rotationalAxisDirection: { x: 0, y: 0, z: 1 }, splineSurfaceSettings: {},
    rmfRibbonTwistEnabled: false, rmfRibbonTwistTurns: 1, surfaceRevisionTrackerRef: { current: new Map() },
    weierstrassGExpr: "z", weierstrassPhiExpr: "1", weierstrassResolution: 20, weierstrassRecenter: false,
  });
  return { context, render: () => memoScript.runInNewContext(context) as ReturnType<typeof adaptSurfaceDefinition> };
}

describe("Live canonical Surface memo wiring", () => {
  it("applies the Torus sampling guard atomically when selecting the source", () => {
    const context = { resolution: 160, selected: "plane", compareEnabled: false,
      leaveProjectDocumentView: () => {}, setDatasetKind: () => {}, setSurfaceViewerKind: () => {},
      setParamSurfaceId: (id: string) => { context.selected = id; },
      setParamResolution: (update: (value: number) => number) => { context.resolution = update(context.resolution); } };
    selectTorusScript.runInNewContext(context);
    expect(context).toMatchObject({ selected: "torus", resolution: 40 });
    const { render, context: memoContext } = canonicalSurfaceRender();
    Object.assign(memoContext, { paramSurfaceId: "torus", paramResolution: context.resolution });
    const selected = render();
    // Reopening the same guarded source must reuse its recorded revision.
    const reopened = canonicalSurfaceRender();
    Object.assign(reopened.context, { paramSurfaceId: "torus", paramResolution: 40,
      surfaceRevisionTrackerRef: { current: new Map([[selected.identity.surfaceId,
        { fingerprint: selected.fingerprint, revision: selected.identity.surfaceRevision }]]) } });
    expect(reopened.render().identity.key).toBe(selected.identity.key);
  });

  it("qualifies each built-in Torus axis and uses boundary stencils for trimmed endpoints", () => {
    const { context, render } = canonicalSurfaceRender();
    context.paramSurfaceId = "torus";
    context.activeParamDomain = { uMin: -Math.PI, uMax: Math.PI, vMin: -1, vMax: 1 };
    const band = render();
    expect(band.domain).toMatchObject({ u: { periodic: true }, v: { periodic: false } });

    const check = (definition: typeof band, parameter: readonly [number, number], boundary: boolean) => {
      const expected = representedNumericPreset(definition)!(...parameter);
      const point = evaluateSurfaceReportDifferential({ definition, parameter, position: expected });
      expect(point?.masks).toMatchObject({ valid: true, boundary, uncertain: false });
      point!.jet!.position.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis], 10));
      const cosV = Math.cos(parameter[1]);
      expect(Math.abs(point!.gaussianCurvature! - cosV / (0.5 * (1.4 + 0.5 * cosV)))).toBeLessThan(1e-4);
    };
    check(band, [-Math.PI, -1], true);
    check(band, [-Math.PI, 1], true);
    check(band, [Math.PI, 0], false);

    context.activeParamDomain = { ...context.activeParamDomain, uMin: -0.5, uMax: 0.5 };
    const patch = render();
    expect(patch.identity.surfaceRevision).toBe(band.identity.surfaceRevision + 1);
    expect(patch.domain).toMatchObject({ u: { periodic: false }, v: { periodic: false } });
    check(patch, [0.5, 0], true);

    context.activeParamDomain = { ...context.activeParamDomain, vMin: -Math.PI, vMax: Math.PI };
    const vBand = render();
    expect(vBand.domain).toMatchObject({ u: { periodic: false }, v: { periodic: true } });
    check(vBand, [0, Math.PI], false);
  });

  it("keys restored formulas and units to their committed document, revision, and sampling", () => {
    const { context, render } = canonicalSurfaceRender();
    context.paramSurfaceId = "custom";
    const plane = (length: string) => new SurfaceDocumentAdapter(createSurfaceDocument({
      stableKey: ["wiring-plane", length], metadata: { title: "Calibrated plane" },
      source: {
        representation: "parametric", definition: { familyId: "custom", expressions: { x: "u", y: "v", z: "0" } },
        domain: { kind: "parameter", u: { min: -1, max: 1 }, v: { min: -1, max: 1 } },
        parameters: {}, units: { length }, orientation: { sign: 1 }, branchPolicy: null,
      },
    }));
    const metres = plane("m"), millimetres = plane("mm");
    const renderDocument = (adapter: SurfaceDocumentAdapter) => {
      context.editableNativeSurface = { adapter, document: adapter.document() };
      return render();
    };
    const original = renderDocument(metres);
    const other = renderDocument(millimetres);
    expect(other.domain).toEqual(original.domain);
    expect(other.source).toEqual(original.source);
    expect(original.units.length).toBe("m");
    expect(other.units.length).toBe("mm");
    expect(original.identity).toMatchObject({
      surfaceId: metres.document().identity.id, surfaceRevision: metres.document().identity.revision,
    });
    const key = (identity: typeof original.identity) => analysisResultKey(identity, "surface-convergence");
    expect(key(other.identity)).not.toBe(key(original.identity));

    expect(renderDocument(metres).identity.key).toBe(original.identity.key);
    context.paramResolution = 32;
    const sampled = render();
    expect(sampled.sampling).toMatchObject({ uSegments: 32, vSegments: 32 });
    expect(sampled.identity.surfaceRevision).toBe(original.identity.surfaceRevision);
    expect(key(sampled.identity)).not.toBe(key(original.identity));
    expect(sampled.identity.key).toContain(metres.document().identity.structuralHash);

    const { source } = metres.document();
    metres.commitSource({ ...source, definition: { ...source.definition, expressions: { x: "2*u", y: "v", z: "0" } } });
    const edited = renderDocument(metres);
    expect(edited.identity.surfaceRevision).toBe(original.identity.surfaceRevision + 1);
    expect(edited.source.expressions?.x).toBe("2*u");
    metres.undo();
    const undone = renderDocument(metres);
    expect(undone.identity.surfaceRevision).toBe(edited.identity.surfaceRevision + 1);
    expect(undone.source.expressions).toEqual(original.source.expressions);
    expect(undone.units.length).toBe("m");
  });

  it("responds immediately to profile and axis edits in the actual App memo", () => {
    const { context, render } = canonicalSurfaceRender();
    const before = render(); context.rotationalProfileRExpr = "2";
    const radius = render(); expect(radius.identity.key).not.toBe(before.identity.key);
    context.rotationalAxisOrigin = { x: 1, y: 0, z: 0 };
    expect(render().identity.key).not.toBe(radius.identity.key);
  });

  it("advances the Weierstrass source when rescaling changes represented geometry", () => {
    const { context, render } = canonicalSurfaceRender(); context.surfaceViewerKind = "weierstrass";
    const before = render(); context.weierstrassRecenter = true;
    expect(render().identity.key).not.toBe(before.identity.key);
    expect(render().source.settings).toMatchObject({ recenterRescale: true });
  });
});
