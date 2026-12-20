import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const require = createRequire(resolve("renderer/package.json"));
const { buildSync } = require("esbuild");
const out = "output/math/language-inventory.cjs";
const registry = "packages/core/src/languageRegistry.ts";
const modules = [
  "languageFixtures",
  "nativeMathematicalOperationRegistry",
  "nativeMathematicalOperations",
  "scientificCapabilityRegistry",
  "nativeCommands",
  "nativeSymbolicCommands",
  "nativeSolidCommands",
  "nativeSurfaceCommands",
  "nativeGraphCommands",
  "mathematicalQuadrature",
  "mathematicalOde",
  "mathematicalOptimization",
  "mathematicalAlgebra",
  "mathematicalPolynomial",
  ...(existsSync(registry) ? ["languageRegistry"] : []),
];
buildSync({
  stdin: {
    contents: modules.map((m) => 'export * from "./packages/core/src/' + m + '";').join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  outfile: out,
});
const api = require(resolve(out)),
  fixtures = api.languageFixtures;
assert.equal(new Set(fixtures.map((f) => f.id)).size, 89);
assert.equal(new Set(fixtures.map((f) => f.head)).size, 80);
assert.ok(fixtures.length === 89 && fixtures.every((f) => f.status === "proposed"));
const baseline = "8b6b9543586d4c3867db38c68a287eb670d2f69d";
const table = [];
function row(id, file, fn, broker, validation, oracle, reference, ui) {
  const path = "packages/core/src/" + file + ".ts";
  assert.ok(existsSync(path) && typeof api[fn] === "function", fn);
  table.push([id, path + "#" + fn, broker, validation, oracle, reference, ui]);
}
for (const { id } of api.NATIVE_MATHEMATICAL_OPERATIONS) {
  const operation = api.SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(id);
  assert.ok(operation);
  row(
    id,
    "nativeMathematicalOperations",
    "executeNativeMathematicalOperation",
    operation.implementationId,
    "native result contract",
    "unrated",
    "unrated",
    "unverified",
  );
}
for (const [file, fn] of [
  ["mathematicalPolynomial", "mathematicalPolynomialFromAst"],
  ["mathematicalAlgebra", "integrateMathematicalPolynomial"],
  ["mathematicalQuadrature", "integrateMathematicalNumeric"],
  ["mathematicalOde", "solveMathematicalOde"],
  ["mathematicalOptimization", "optimizeMathematicalExpression"],
])
  row(fn, file, fn, "direct only", "core unit", "unrated", "unrated", "unverified");
for (const [family, file, fn, ref] of [
  ["numeric", "nativeCommands", "runNativeCommand", "D-28"],
  ["graph", "nativeGraphCommands", "runGraphCommand", "D-32/33"],
  ["surface", "nativeSurfaceCommands", "runSurfaceCommand", "D-30/31"],
  ["solid", "nativeSolidCommands", "runSolidCommand", "D-34/35"],
])
  row(
    family,
    file,
    fn,
    "command adapter",
    file + ".test.ts",
    "see qualification guide",
    ref + " pending",
    "Commands",
  );
row(
  "symbolic",
  "nativeSymbolicCommands",
  "runSymbolicCommand",
  "command adapter",
  "nativeSymbolicCommands.test.ts",
  "closed forms over 9 points",
  "D-36/37 pending",
  "Commands, polynomial Notebook",
);
const descriptors = api.commandRegistry;
for (const d of descriptors.filter((e) => e.handler)) {
  assert.equal(typeof api.commandHandlers[d.handler], "function");
  assert.doesNotThrow(() => api.runNativeCommand(d.example), d.head);
}
const signatures = descriptors.map((d) => [
  d.id,
  d.syntax,
  d.handler ?? d.program ?? "help only",
  d.operation ?? "—",
  d.fixtures.join(","),
  d.handler ? "executable example" : d.program ? "program example" : "—",
]);
assert.equal(new Set(signatures.map((s) => s[0])).size, signatures.length);
const markdown = (header, rows) =>
  [header, header.map(() => "---"), ...rows].map((r) => "| " + r.join(" | ") + " |").join("\n");
const report =
  [
    "# Native language inventory v1",
    "Baseline " + baseline + ". Regenerate from the checkout with `node tools/math/language/inventory.mjs`.",
    "Each listed API resolves to an exported function. Direct only means no dedicated native mathematical broker ID. UI entries identify source wiring. Platform qualification is recorded separately in baseline.md.",
    markdown(
      ["Operation", "Callable API", "Binding", "Validation", "Independent oracle", "Live comparison", "UI"],
      table,
    ),
    "## Command signatures",
    "Catalog v1 has 89 proposed fixtures for 80 heads. A binding indicates subset support only. No proposal counts as a passed fixture.",
    markdown(["Key", "Syntax", "Adapter", "Linked operation", "Fixture IDs", "Validation"], signatures),
  ].join("\n\n") + "\n";
const path = "tools/math/language/inventory.md";
if (process.argv.includes("--check")) assert.equal(report, readFileSync(path, "utf8").replaceAll("\r\n", "\n"));
else writeFileSync(path, report);
writeFileSync("output/math/commands.json", JSON.stringify(descriptors, null, 2) + "\n");
