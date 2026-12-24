import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { cpus, platform, release, arch } from "node:os";
import { resolve } from "node:path";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const commit = git("rev-parse", "HEAD");
const out = resolve("output", "curve-acceptance", commit);
mkdirSync(out, { recursive: true });
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const manifest = {
  commit,
  tree: git("rev-parse", "HEAD^{tree}"),
  trackedChanges: git("status", "--short", "--untracked-files=no"),
  node: process.version,
  cpu: cpus()[0].model,
  platform: platform(),
  release: release(),
  arch: arch(),
  started: new Date().toISOString(),
  fixtures: {},
  runs: [],
  web: "unverified",
  independentReproduction: "unverified",
  installedWindows: "unverified",
  installedAndroid: "unverified",
  desktop: "unverified",
  mobile: "unverified",
  sage: "unverified",
  wolfram: "unverified",
};
for (const path of [
  "wolfram/curveinvariants.wls",
  "renderer/src/math/__snapshots__/graphCurveContinuity.test.ts.snap",
  "renderer/src/graph2d/__snapshots__/implicitComponent.test.ts.snap",
])
  manifest.fixtures[path] = sha(path);
function run(name, cwd, args) {
  const started = Date.now(),
    log = resolve(out, name + ".log");
  const r = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 600000,
    maxBuffer: 16000000,
  });
  writeFileSync(log, (r.stdout ?? "") + (r.stderr ?? "") + (r.error?.message ?? ""));
  const status = r.status === 0 ? "passed" : "failed";
  manifest.runs.push({
    name,
    cwd,
    args,
    status,
    elapsedMs: Date.now() - started,
    log: name + ".log",
    sha256: sha(log),
  });
  console.log(name, status, log);
  if (status === "failed") process.exitCode = 1;
}
run("cli-build", ".", ["scripts/build-math.mjs"]);
run("cli", ".", ["--test", "tools/math/languageCli.test.mjs"]);
run("inventory", ".", ["tools/math/language/inventory.mjs", "--check"]);
run("native", "renderer", [
  "node_modules/vitest/vitest.mjs",
  "run",
  "--maxWorkers=2",
  "--testTimeout=60000",
  ...[
    "src/graph2d/previewSampling.test.ts",
    "src/math/sectionAnalysis.test.ts",
    "src/math/adaptiveSections.test.ts",
    "src/math/meshSection.test.ts",
    "src/math/obliqueSection.test.ts",
    "src/math/sectionVolume.test.ts",
    "src/math/adaptiveVolume.test.ts",
    "src/math/closedMesh.test.ts",
    "src/math/closedMeshReference.test.ts",
    "src/math/meshGeometryDiagnostics.test.ts",
    "src/math/meshGeometryAdvanced.test.ts",
    "src/math/solidValidity.test.ts",
    "src/math/solidBoolean.test.ts",
    "src/math/meshHomology.test.ts",
    "src/math/discreteSurface.test.ts",
    "src/math/meshHeat.test.ts",
    "src/math/meshBands.test.ts",
    "src/math/meshPatches.test.ts",
    "src/math/meshAreaProfile.test.ts",
    "src/math/meshContour.test.ts",
    "src/math/meshDistance.test.ts",
    "src/math/meshHarmonic.test.ts",
    "src/math/meshPath.test.ts",
    "src/graph2d/meshStudy.test.ts",
    "src/graph2d/booleanStudy.test.ts",
    "src/graph2d/solidStudy.test.ts",
    "src/components/GeometrySpatialPair.test.tsx",
    "src/graph2d/geometryEvidence.test.ts",
    "src/graph2d/meshGeometrySeries.test.ts",
    "src/graph2d/meshGeometryArchive.test.ts",
    "src/graph2d/meshReferenceSeries.test.ts",
    "src/graph2d/meshReferenceArchive.test.ts",
    "src/graph2d/closedMeshSeries.test.ts",
    "src/graph2d/closedMeshArchive.test.ts",
    "src/math/volumeConvergence.test.ts",
    "src/graph2d/sectionProjects.test.ts",
    "src/graph2d/ringPackage.test.ts",
    "src/graph2d/planeProject.test.ts",
    "src/graph2d/volumeSeries.test.ts",
    "src/graph2d/volumeArchive.test.ts",
    "src/projects/graphRevolutionStudy.test.ts",
    "src/graph2d/linkedSections.test.ts",
    "src/graph2d/sectionHistory.test.ts",
    "src/kernel/curveReference.test.ts",
    "src/kernel/wolframSpectral.test.ts",
    "src/graph2d/planeCurveEvidence.test.ts",
    "src/graph2d/implicitPoint.test.ts",
    "src/graph2d/curveSection.test.ts",
    "src/graph2d/sectionSigns.test.ts",
    "src/graph2d/implicitArea.test.ts",
    "src/graph2d/regionStudy.test.ts",
    "src/graph2d/regionBoolean.test.ts",
    "src/graph2d/regionIntegrals.test.ts",
    "src/graph2d/experimentJourney.test.ts",
    "src/graph2d/experimentProjection.test.ts",
    "src/graph2d/graphProjection.test.ts",
    "src/kernel/experiment.test.ts",
    "src/kernel/graphExecution.test.ts",
    "src/math/journeyStudies.test.ts",
    "src/projects/scientificIsosurfaceMesh.test.ts",
    "src/services/sageOperationExecution.test.ts",
    "src/graph2d/curveTrace.test.ts",
    "src/graph2d/graph2dSampling",
    "src/graph2d/graphVisit.test.ts",
    "src/graph2d/graph2dParametric",
    "src/graph2d/graph2dSingularity",
    "src/graph2d/graph2dReport",
    "src/graph2d/GraphReportSingularityOverlay.test.tsx",
    "src/math/graphCurveContinuity.test.ts",
    "src/math/nativeCurveCommands.test.ts",
    "src/math/nativeGraphCommands.test.ts",
    "src/curveAnalysis/differentialGeometry.test.ts",
    "src/curveAnalysis/splineFit.test.ts",
    "src/curveAnalysis/curveSurfaceCursor.test.ts",
    "src/graph2d/implicitComponent.test.ts",
    "src/core/graph2dPersistence.test.ts",
    "src/projects/nativeProjectRestore.test.ts",
    "src/graph2d/inspectorIntervals.test.ts",
  ],
]);
if (process.argv.includes("--web")) {
  const build = "apps/web/dist/index.html";
  if (!existsSync(build)) throw Error("Build the candidate before web qualification");
  manifest.web = { indexSha256: sha(build), status: "unverified" };
  run("web", ".", [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.kernel.config.ts",
    "--grep",
    // Include new numbered cases without maintaining a list of individual milestones.
    "(?:GC-|GUX-|MK-I)[0-9]+",
    "--reporter=list",
  ]);
  manifest.web.status = manifest.runs.at(-1).status;
}
writeFileSync(resolve(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
