import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { platform, arch } from "node:os";
const require = createRequire(resolve("renderer/package.json"));
const { buildSync } = require("esbuild");
const cli = resolve("output/math/languageCli.cjs");
const start = performance.now();
const modules = [
  "languageFixtures",
  "languageRegistry",
  "languageSession",
  "languageNotebook",
  "nativeGraphCommands",
  "nativeSurfaceCommands",
];
const build = (platform, format) =>
  buildSync({
    stdin: {
      contents: modules.map((m) => 'export * from "./packages/core/src/' + m + '";').join("\n"),
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform,
    format,
    globalName: "language",
    write: false,
  }).outputFiles[0].text;
const path = resolve("output/math/profile.cjs");
writeFileSync(path, build("node", "cjs"));
const api = require(path);
const fixtures = api.languageFixtures;
assert.equal(fixtures.length, 89);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs(a - b) < 1e-10;
const point = (p, q) => p?.length === q.length && p.every((v, i) => near(v, q[i]));
function verify(f, v) {
  const n = Number(f.id.slice(2));
  if (n <= 52) {
    const normalized = String(v?.display ?? v).replaceAll(" ", "");
    const equivalent = { 34: "x^2+2*x+1", 35: "(x+1)*(x-1)", 41: "1/3*x^3" };
    if (n === 43 || n === 46) return near(Number(normalized), Number(f.expected));
    if (n === 11 || n === 12) return v.head === "Boolean" && v.data === (f.expected === "True");
    return normalized === f.expected || normalized === equivalent[n];
  }
  const a = v.layers?.[0],
    b = v.layers?.[1],
    s = v.objects?.[0],
    c = v.root;
  const probe = (x, l = a) => api.prepareNativeCurve(l).probe(x).point;
  const disk = (l) => l.kind === "Circle" && point(l.center, [0, 0]) && l.radius === 1;
  switch (n) {
    case 53:
      return (
        v.layers.length === 1 &&
        point(probe(Math.PI / 2), [Math.PI / 2, 1]) &&
        point(probe(Math.PI), [Math.PI, 0])
      );
    case 54:
      return (
        v.layers.length === 2 &&
        point(probe(0), [0, 0]) &&
        point(probe(0, b), [0, 0]) &&
        probe(1)[1] === -probe(1, b)[1]
      );
    case 55:
    case 58:
      return disk(a);
    case 56:
      return a.kind === "Point" && same(a.points, [[1, 2]]);
    case 57:
      return (
        a.kind === "Line" &&
        same(a.points, [
          [0, 0],
          [1, 1],
        ])
      );
    case 59:
      return (
        a.kind === "Polygon" &&
        same(a.points, [
          [0, 0],
          [1, 0],
          [0, 1],
        ])
      );
    case 60:
      return same(v.data, [1, 0, 0]);
    case 61:
      return same(v.data, [0.5]);
    case 62:
      return (
        a.kind === "ListPlot" &&
        same(a.points, [
          [1, 2],
          [3, 4],
        ])
      );
    case 63:
      return (
        point(probe(0), [1, 0]) && point(probe(Math.PI / 2), [0, 1]) && point(probe(2 * Math.PI), [1, 0])
      );
    case 64:
    case 65:
      return s.shape === "Sphere" && point(s.center, [0, 0, 0]) && point(s.size, [2, 2, 2]);
    case 66:
      return s.shape === "Sphere" && point(s.center, [1, 2, 3]) && point(s.size, [4, 4, 4]);
    case 67:
      return s.shape === "Cuboid" && point(s.size, [1, 2, 3]) && point(s.center, [0.5, 1, 1.5]);
    case 68:
    case 69: {
      const t = n === 68 ? 1 : 0.5;
      return point(api.prepareNativeSurface(v.document).probe([t, t]).position, [t, t, n === 68 ? 2 : 0.25]);
    }
    case 70:
      return disk(a) && b.kind === "Point" && same(b.points, [[0, 0]]);
    case 71:
      return v.control?.initial === 1 && v.control?.max === 4;
    case 72:
      return v.initial.a === 2 && v.sliders[0].step === 1;
    case 73:
    case 74:
      return c.kind === "Dynamic" && v.initial.x === 2;
    case 75:
    case 76:
    case 77:
      return c.kind === "Slider" && c.spec.max === [1, 3, 5][n - 75];
    case 78:
      return c.kind === "Button" && v.initial.x === 0;
    case 79:
      return c.kind === "Checkbox" && v.initial.x === false;
    case 80:
      return c.kind === "InputField" && v.initial.x === 1;
    case 81:
      return c.kind === "Panel" && c.children[0].text === "Demo";
    case 82:
      return c.kind === "Grid" && c.children.length === 2 && c.children.every((r) => r.children.length === 2);
    case 83:
    case 84:
      return c.kind === (n === 83 ? "Row" : "Column") && c.children.length === 2;
    case 85:
      return c.kind === "Cell" && c.text === "Study" && c.style === "Title";
    case 86:
      return c.kind === "Notebook" && c.children.length === 1 && c.children[0].text === "A";
    default:
      return false;
  }
}
function status(f, v) {
  try {
    return verify(f, v) ? (f.profile === "WL-UI" ? "model only" : "match") : "mismatch";
  } catch {
    return "mismatch";
  }
}
const browserMode = process.argv.includes("--browser");
let browserResults = [];
if (browserMode) {
  const { chromium } = createRequire(resolve("package.json"))("playwright");
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: build("browser", "iife") });
    browserResults = await page.evaluate(() =>
      language.languageFixtures.map((f) => {
        try {
          if (language.notebookProgram(f.input))
            return { book: language.runNotebook(f.input, null, 0, f.id).after };
          return { value: language.createLanguageSession().run(f.input).value };
        } catch (e) {
          return { error: String(e) };
        }
      }),
    );
  } finally {
    await browser.close();
  }
}
const rows = fixtures.map((f, i) => {
  assert.equal(f.id, "WL" + String(i + 1).padStart(3, "0"));
  const owners = api.commandRegistry.filter((d) => d.fixtures.includes(f.id));
  assert.equal(owners.length, 1);
  assert.equal(owners[0].head, f.head);
  const p = spawnSync(process.execPath, [cli, "--evaluate", f.input], { encoding: "utf8", timeout: 15000 });
  if (p.error) throw p.error;
  const r = JSON.parse(p.stdout);
  const outcome =
    r.status === "blocked"
      ? r.diagnostics[0].code === "LANG007"
        ? "frontend required"
        : "blocked"
      : r.status === "evaluated" && !r.record.result.effects.length
        ? status(f, r.record.result.value)
        : "unsupported";
  const web = browserResults[i];
  const browser = !web
    ? "unverified"
    : web.error
      ? "unsupported"
      : web.book
        ? same(web.book.cells, [
            i === 87 ? { text: "Study", style: "Title" } : { text: "A", style: "Text" },
          ]) && web.book.cursor === 1
          ? "model only"
          : "mismatch"
        : status(f, web.value);
  return {
    id: f.id,
    owner: owners[0].id,
    profile: f.profile,
    signature: f.signature,
    example: f.input,
    cli: outcome,
    browser,
  };
});
const out = resolve("output/math");
writeFileSync(
  out + "/platform-evidence.json",
  JSON.stringify(
    {
      platform: platform(),
      arch: arch(),
      node: process.version,
      elapsedMs: performance.now() - start,
      peakRssKiB: process.resourceUsage().maxRSS,
      rows,
    },
    null,
    2,
  ),
);
const table =
  [
    "# Math3D Language 1 preview · baseline examples",
    "",
    "See [scope, limitations and reproduction](README.md). Only the example in each row was tested. The signature is a catalog label. A model check does not exercise all interactions.",
    "",
    "| Fixture | Owner | Profile | Signature | Example | CLI | Chromium kernel |",
    "|---|---|---|---|---|---|---|",
    ...rows
      .map((r) =>
        [r.id, r.owner, r.profile, "`" + r.signature + "`", "`" + r.example + "`", r.cli, r.browser]
          .map((s) => s.replaceAll("|", "\\|"))
          .join(" | "),
      )
      .map((s) => "| " + s + " |"),
  ].join("\n") + "\n";
const failures = rows.filter(
  (r, i) =>
    r.cli !== (i >= 86 ? "frontend required" : r.profile === "WL-UI" ? "model only" : "match") ||
    (browserMode && r.browser !== (i >= 86 || r.profile === "WL-UI" ? "model only" : "match")),
);
if (browserMode && !failures.length) {
  const generated =
    "// Generated by tools/math/language/profile.mjs --browser\nexport const observed:Record<string,string[]>=" +
    JSON.stringify(
      Object.fromEntries(rows.map((r) => [r.id, [r.owner, r.signature, r.example, r.cli, r.browser]])),
      null,
      2,
    ) +
    ";\n";
  const evidence = "renderer/src/kernel/languageProfile.generated.ts";
  if (process.argv.includes("--check"))
    assert.equal(readFileSync(evidence, "utf8").replaceAll("\r\n", "\n"), generated);
  else writeFileSync(evidence, generated);
  const file = "tools/math/language/profile.md";
  if (process.argv.includes("--check"))
    assert.equal(readFileSync(file, "utf8").replaceAll("\r\n", "\n"), table);
  else writeFileSync(file, table);
}
for (const k of ["cli", "browser"])
  console.log(
    k,
    Object.fromEntries(
      [...new Set(rows.map((r) => r[k]))].map((s) => [s, rows.filter((r) => r[k] === s).length]),
    ),
  );

if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
}
