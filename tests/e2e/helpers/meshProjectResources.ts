import { resolve } from "node:path";
const { buildSync } = require(resolve("renderer/node_modules/esbuild"));
const filename = resolve("tests/fixtures/unified-projects/meshResources.ts");
const { outputFiles } = buildSync({ entryPoints: [filename], bundle: true, platform: "node", format: "cjs", write: false, loader: { ".css": "empty" },
  alias: { "@math3d/core": resolve("packages/core/src/index.ts"), "@math3d/kernel": resolve("packages/kernel/src/index.ts") } });
const FixtureModule = require("node:module").Module;
const compiled = new FixtureModule(filename);
compiled._compile(outputFiles[0].text, filename);
export const meshResourceFixture: () => { project: any; docs: any[]; result: any; raw: string } = compiled.exports.meshResourceFixture;
export const disconnectedPatchResourceFixture: () => { project: any; document: any; raw: string } = compiled.exports.disconnectedPatchResourceFixture;
export const inspectMeshPackage: (raw: string) => { document: any; selection: string[]; positions: number[]; indices: number[]; normals: number[]; uvs: number[]; resourceCount: number }[] = compiled.exports.inspectMeshPackage;
export const pointResourceFixture: () => { project: any; raw: string } = compiled.exports.pointResourceFixture;
export const scalarVolumeResourceFixture: () => { project: any; docs: any[]; result: any; raw: string } = compiled.exports.scalarVolumeResourceFixture;
export const rotatedScalarVolumeResourceFixture: typeof import("../../fixtures/unified-projects/meshResources").rotatedScalarVolumeResourceFixture = compiled.exports.rotatedScalarVolumeResourceFixture;
export const inspectScalarVolumePackage: (raw: string) => { document: any; values: number[]; bytes: number[] }[] = compiled.exports.inspectScalarVolumePackage;

export const mixedLegacyResourceFixture: () => { project: any; raw: string } = compiled.exports.mixedLegacyResourceFixture;

export const readMixedProjectSelections: (project: any) => any = compiled.exports.readMixedProjectSelections;
