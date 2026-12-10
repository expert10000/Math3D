import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { captureSurfaceEvaluatorSettings, graphSurfaceDomain } from "./liveSurfaceDefinition";
import { adaptSurfaceDefinition, resolveSurfaceRevision, surfaceAdapterFingerprint } from "./infrastructure";

const appSource = ts.createSourceFile("App.tsx", readFileSync(new URL("../App.tsx", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

/** Exercise the real memo boundary without mounting the entire multi-workspace application. */
function canonicalSurfaceRender() {
  const file = appSource;
  let memo: ts.CallExpression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "activeCanonicalSurfaceDefinition") memo = node.initializer as ts.CallExpression;
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (!memo) throw new Error("Missing canonical Surface memo");
  const dependencies = memo.arguments[1] as ts.ArrayLiteralExpression;
  const context: Record<string, any> = {};
  for (const dependency of dependencies.elements) context[dependency.getText(file).split(/[.?]/)[0]] = null;
  let previous: unknown[] | undefined, value: unknown;
  Object.assign(context, { adaptSurfaceDefinition, resolveSurfaceRevision, surfaceAdapterFingerprint, captureSurfaceEvaluatorSettings, graphSurfaceDomain,
    useMemo: (compute: () => unknown, next: unknown[]) => {
      if (!previous || next.some((entry, index) => !Object.is(entry, previous![index]))) { value = compute(); previous = next; }
      return value;
    },
    activeSavedSurfaceBinding: null, activeSavedSurfaceDocument: null, surfaceViewerKind: "param", paramSurfaceId: "rotationalGraph",
    activeGraphDomain: { xSpan: 2, ySpan: 3 }, activeWeierstrassDomain: { uMin: -1, uMax: 1, vMin: -1, vMax: 1 }, safeImplicitBakeBounds: {},
    activeParamDomain: { uMin: 0, uMax: 2 * Math.PI, vMin: -1, vMax: 1 }, paramResolution: 20,
    PARAM_SURFACES_META: [], WEIERSTRASS_PRESETS: [], wrapFlagsFor: () => ({ wrapU: true, wrapV: false }), paramSurfaceSourceKindFor: () => "constructed",
    rotationalProfileMode: "formula", rotationalProfileRExpr: "1", rotationalProfileZExpr: "v", rotationalProfilePointsText: "",
    rotationalAxisOrigin: { x: 0, y: 0, z: 0 }, rotationalAxisDirection: { x: 0, y: 0, z: 1 }, splineSurfaceSettings: {},
    rmfRibbonTwistEnabled: false, rmfRibbonTwistTurns: 1, surfaceRevisionTrackerRef: { current: new Map() },
    weierstrassGExpr: "z", weierstrassPhiExpr: "1", weierstrassResolution: 20, weierstrassRecenter: false,
  });
  const code = ts.transpileModule(memo.getText(file), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return { context, render: () => runInNewContext(code, context) as ReturnType<typeof adaptSurfaceDefinition> };
}

describe("Live canonical Surface memo wiring", () => {
  it("applies the Torus sampling guard atomically when selecting the source", () => {
    const file = appSource;
    let handler: ts.Expression | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(file) === "handlePickParamSurface") handler = node.initializer;
      ts.forEachChild(node, visit);
    };
    visit(file);
    if (!handler) throw new Error("Missing parametric Surface selection handler");
    const context = { resolution: 160, selected: "plane", compareEnabled: false,
      leaveProjectDocumentView: () => {}, setDatasetKind: () => {}, setSurfaceViewerKind: () => {},
      setParamSurfaceId: (id: string) => { context.selected = id; },
      setParamResolution: (update: (value: number) => number) => { context.resolution = update(context.resolution); } };
    const code = ts.transpileModule(`(${handler.getText(file)})("torus")`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    runInNewContext(code, context);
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
