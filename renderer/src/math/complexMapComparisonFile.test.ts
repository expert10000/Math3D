import { describe, expect, it } from 'vitest';
import { COMPLEX_MAP_COMPARISON_MAX_BYTES, exportComplexMapComparisonFile, parseComplexMapComparisonFile } from './complexMapComparisonFile';
import { parameterFamilySpec } from './complexMapScience';
import type { ComplexMapSnapshot } from './complexMapTasks';

function snapshot(family: number, parameter: number): ComplexMapSnapshot {
  return { family, parameter, spec: {
    ...parameterFamilySpec(family, parameter), reExpr:'u', imExpr:'v', uMin:-1.5, uMax:2, vMin:.75, vMax:-1,
    nu:41, nv:83, sweepAxis:'v', outputMode:'both', wScale:3, clampAbs:5,
    showIsolines:true, isolinesCountU:11, isolinesCountV:13, sheetIndex:1, sheetMode:'single', branchCutAngle:.5,
  }};
}

describe('Portable Complex family comparison', () => {
  it.each([[0], [1, 2], [3, 4]])('round-trips the named families and their saved view settings (%s)', (...families) => {
    const input = families.map((family, index) => snapshot(family, .5 + .25 * index));
    const text = exportComplexMapComparisonFile(input);
    expect(parseComplexMapComparisonFile(text)).toEqual(input);
    expect(exportComplexMapComparisonFile(parseComplexMapComparisonFile(text))).toBe(text);
    expect(text).not.toMatch(/fExpr|algebraicEquation|snapshotGaps|surfaceLines/);
  });

  it('uses one UTF-8 limit for its own wire format and input files', () => {
    const valid = exportComplexMapComparisonFile([snapshot(2,.5)]);
    expect(parseComplexMapComparisonFile(valid.padEnd(COMPLEX_MAP_COMPARISON_MAX_BYTES))).toHaveLength(1);
    expect(() => parseComplexMapComparisonFile(valid.padEnd(COMPLEX_MAP_COMPARISON_MAX_BYTES + 1))).toThrow('16 KiB');
    expect(() => parseComplexMapComparisonFile('é'.repeat(COMPLEX_MAP_COMPARISON_MAX_BYTES/2 + 1))).toThrow('16 KiB');
    expect(() => parseComplexMapComparisonFile('{')).toThrow('valid JSON');
  });

  it('rejects unsupported containers and versions before accepting snapshots', () => {
    const file = JSON.parse(exportComplexMapComparisonFile([snapshot(2,.5)]));
    expect(() => parseComplexMapComparisonFile(JSON.stringify({format:'math3d.complex-session', document:{}}))).toThrow('family comparison file');
    expect(() => parseComplexMapComparisonFile(JSON.stringify({...file, version:2, evidence:{}}))).toThrow('version');
    expect(() => parseComplexMapComparisonFile(JSON.stringify({...file, snapshots:[]}))).toThrow('one or two');
    expect(() => parseComplexMapComparisonFile(JSON.stringify({...file, snapshots:Array(3).fill(file.snapshots[0])}))).toThrow('one or two');
  });

  it.each([
    {family:'unregistered'}, {parameter:2.1}, {fExpr:'exp(z)'}, {view:{unexpected:2}},
  ])('rejects an invalid second snapshot as a whole', patch => {
    const file = JSON.parse(exportComplexMapComparisonFile([snapshot(2,.5), snapshot(2,.75)]));
    Object.assign(file.snapshots[1], patch);
    expect(() => parseComplexMapComparisonFile(JSON.stringify(file))).toThrow();
  });

  it.each([
    {nu:401}, {nv:1.5}, {vMin:-1}, {uMin:-1e308, uMax:1e308}, {sheetIndex:99}, {outputMode:'arbitrary'},
    {wScale:null}, {clampAbs:-1}, {showIsolines:'true'}, {isolinesCountU:999},
  ])('rejects invalid view inputs before they can reach the worker', patch => {
    const file = JSON.parse(exportComplexMapComparisonFile([snapshot(2,.5)]));
    Object.assign(file.snapshots[0].view, patch);
    expect(() => parseComplexMapComparisonFile(JSON.stringify(file))).toThrow();
  });
});
