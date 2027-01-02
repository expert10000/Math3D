import { expect, it } from "vitest";
import { readComparisonView, writeComparisonView, type ComparisonView, type ComparisonViewpoint } from "./comparisonCheckpoint";
import type { CameraSyncState } from "../components/SurfaceViewer";

const camera = {
  position: { x: 2, y: 1, z: 3 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 },
};
const readPose = (value: unknown) => value as CameraSyncState | null;
const legacy: ComparisonView = { revision: "source/r1", layout: "split", width: 58, linked: false, repair: false,
  poses: [camera, null] };
const { revision: _revision, ...presentation } = legacy;
const mark: ComparisonViewpoint = { ...presentation, projection: "orthographic", name: "Face 5", face: 5 };

it("reads legacy comparison checkpoints without adding fields to their hash", () => {
  const saved = writeComparisonView(legacy);
  expect(readComparisonView(saved, readPose)).toEqual(saved);
});

it("round-trips named views with exact face identity and independent poses", () => {
  const saved = writeComparisonView({ ...legacy, projection: "orthographic", viewpoints: [mark] });
  expect(readComparisonView(JSON.parse(JSON.stringify(saved)), readPose)).toEqual(saved);
});

it("withholds invalid or altered comparison viewpoints", () => {
  const saved = writeComparisonView({ ...legacy, viewpoints: [mark] });
  expect(() => readComparisonView({ ...saved, viewpoints: [{ ...mark, face: 6 }] }, readPose)).toThrow(/changed/);
  expect(() => readComparisonView(writeComparisonView({ ...legacy, viewpoints: [mark, mark] }), readPose))
    .toThrow(/Duplicate/);
  expect(() => readComparisonView(writeComparisonView({ ...legacy, viewpoints: [{ ...mark, face: -1 }] }), readPose))
    .toThrow(/Invalid comparison viewpoint/);
});
