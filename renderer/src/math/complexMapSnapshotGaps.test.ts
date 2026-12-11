import { describe, expect, it } from 'vitest';
import { appendSnapshotGap, snapshotGapAxis, snapshotRangesOverlap, snapshotSliceAt, type SnapshotPreviewInterval } from './complexMapSnapshotGaps';

describe('Saved Complex gap comparison', () => {
  it('preserves different evidence at touching ranges while joining same-evidence spans in reverse domains', () => {
    const intervals: SnapshotPreviewInterval[] = [];
    appendSnapshotGap(intervals, 2, 1, ['unresolved']);
    appendSnapshotGap(intervals, 1, 0, ['unresolved']);
    appendSnapshotGap(intervals, 0, -1, ['pole']);
    expect(intervals).toEqual([{start: 0, end: 2, reasons: ['unresolved']}, {start: -1, end: 0, reasons: ['pole']}]);
  });

  it('compares positions without transferring a peer range’s cause', () => {
    const uncertain: SnapshotPreviewInterval = {start: -.51, end: -.49, reasons: ['unresolved']};
    const pole: SnapshotPreviewInterval = {start: -.505, end: -.495, reasons: ['pole']};
    const separated: SnapshotPreviewInterval = {start: -.76, end: -.74, reasons: ['pole']};
    expect(snapshotRangesOverlap(uncertain, pole)).toBe(true);
    expect(snapshotRangesOverlap(uncertain, separated)).toBe(false);
    expect(uncertain.reasons).toEqual(['unresolved']);
    const axis = snapshotGapAxis([uncertain, pole, separated]);
    expect(axis.percent(separated.end)).toBeLessThan(axis.percent(uncertain.start));
    expect(axis.percent(pole.start)).toBeGreaterThan(axis.percent(uncertain.start));
  });

  it('distinguishes absent reports, unavailable results and unsampled slices', () => {
    const range: SnapshotPreviewInterval = {start: -.51, end: -.49, reasons: ['unresolved']};
    const gaps = [{imaginary: 0, intervals: [range]}];
    expect(snapshotSliceAt(0, {vMin: 1, vMax: .1}, gaps)).toEqual({state:'unsampled'});
    expect(snapshotSliceAt(0, {vMin: 1, vMax: -1})).toEqual({state:'pending'});
    expect(snapshotSliceAt(.5, {vMin: 1, vMax: -1}, gaps)).toEqual({state:'no-gap'});
    expect(snapshotSliceAt(0, {vMin: 1, vMax: -1}, gaps)).toEqual({state:'gaps', intervals:[range]});
  });

  it('keeps point and widely separated ranges on a finite shared scale', () => {
    const point: SnapshotPreviewInterval = {start: Number.MAX_VALUE, end: Number.MAX_VALUE, reasons: ['pole']};
    const axis = snapshotGapAxis([point]);
    expect(Number.isFinite(axis.start) && Number.isFinite(axis.end)).toBe(true);
    expect(axis.percent(point.start)).toBeGreaterThan(0);
    expect(axis.percent(point.start)).toBeLessThan(100);
    const opposite = {...point, start: -point.start, end: -point.end};
    const wide = snapshotGapAxis([opposite, point]);
    expect(wide.percent(opposite.start)).toBeLessThan(wide.percent(point.start));
  });
});
