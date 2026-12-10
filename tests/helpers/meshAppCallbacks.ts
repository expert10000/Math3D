import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { vi } from "vitest";

// Exercise the production callbacks without booting unrelated App workspaces.
const filename = new URL("../../renderer/src/App.tsx", import.meta.url);
const source = readFileSync(filename, "utf8");
const ast = ts.createSourceFile("App.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const callbacks = new Map<string, ts.CallExpression>();
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
    callbacks.set(node.name.getText(ast), node.initializer);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
export function meshAppCallback(name: string, overrides: Record<string, unknown>) {
  const call = callbacks.get(name)!;
  const defaults = Object.fromEntries((call.arguments[1] as ts.ArrayLiteralExpression).elements.map(node => [node.getText(ast), vi.fn()]));
  const context = { ...defaults, useCallback: (fn: unknown) => fn, useScopedCallback: (fn: unknown) => fn, ...overrides };
  const code = ts.transpileModule(`globalThis.callback = ${call.getText(ast)}`, {
    fileName: "callback.tsx", compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, context);
  return (context as typeof context & { callback: (...args: unknown[]) => unknown }).callback;
}
