import { useEffect, useId, useState } from 'react';
import { FAMILY_TEMPLATES } from '../math/complexMapScience';
import { snapshotGapAxis, snapshotRangesOverlap, snapshotSliceAt, type SnapshotPreviewBreak, type SnapshotPreviewInterval } from '../math/complexMapSnapshotGaps';
import type { ComplexMapSnapshot } from '../math/complexMapTasks';
import type { ComplexMapWorkbench } from './useComplexMapWorkbench';

const breakText: Record<SnapshotPreviewBreak, string> = {
  pole: 'A detected pole lies on or near the slice.',
  'branch-cut': 'A sampled segment may touch or cross a branch cut.',
  'branch-collision': 'An estimated algebraic branch collision is near the slice.',
  'sheet-match': 'Root matching could not confirm the same sheet across a segment.',
  unresolved: 'A sample or segment could not be drawn reliably. The cause is uncertain.',
};

const coordinate = (value: number) => Number(value.toPrecision(7)).toString();
const rangeText = ({ start, end }: SnapshotPreviewInterval) => `[${coordinate(start)}, ${coordinate(end)}]`;
const snapshotName = (snapshot: ComplexMapSnapshot, index: number) =>
  `Snapshot ${index + 1} · ${FAMILY_TEMPLATES[snapshot.family].label} · a=${snapshot.parameter.toFixed(2)}`;

type Selection = { snapshot: ComplexMapSnapshot; imaginary: number; start: number; end: number };
type Workbench = Pick<ComplexMapWorkbench, 'snapshots' | 'snapshotFeatures' | 'overlayJob' | 'restoreSnapshot'>;

export function ComplexMapSnapshotComparisons({ workbench }: { workbench: Workbench }) {
  const { snapshots, snapshotFeatures, overlayJob, restoreSnapshot } = workbench;
  const [selection, setSelection] = useState<Selection | null>(null);
  const comparisonId = useId();
  const gaps = overlayJob.value?.snapshotGaps;
  const selectedIndex = selection ? snapshots.indexOf(selection.snapshot) : -1;
  const selectedSlice = selection && selectedIndex >= 0 ? gaps?.[selectedIndex]?.find(gap => gap.imaginary === selection.imaginary) : undefined;
  const selectedRange = selectedSlice?.intervals.find(range => range.start === selection?.start && range.end === selection.end);
  const selectionLost = !!selection && (selectedIndex < 0 || (!!gaps?.[selectedIndex] && !selectedRange));
  useEffect(() => { if (selectionLost) setSelection(null); }, [selectionLost]);

  const rows = selection && selectedRange ? snapshots.map((snapshot, index) => ({
    snapshot, index, slice: snapshotSliceAt(selection.imaginary, snapshot.spec, gaps?.[index]),
  })) : [];
  const allRanges = rows.flatMap(row => row.slice.state === 'gaps' ? row.slice.intervals : []);
  const axis = allRanges.length ? snapshotGapAxis(allRanges) : null;
  const peer = rows.find(row => row.index !== selectedIndex);
  let relation: string | undefined;
  if (selectedRange && peer?.slice.state === 'gaps') {
    relation = peer.slice.intervals.some(range => snapshotRangesOverlap(selectedRange, range))
      ? `Overlaps a reported range in Snapshot ${peer.index + 1}.`
      : `Separate from all reported ranges in Snapshot ${peer.index + 1}.`;
  }

  const intervalRow = (snapshot: ComplexMapSnapshot, index: number, imaginary: number, range: SnapshotPreviewInterval, rangeIndex: number) => {
    const selected = selectedIndex === index && selectedSlice?.imaginary === imaginary && selectedRange === range;
    return <div key={rangeIndex} className="complex-map-gap-evidence">
      <span>{range.reasons.map(reason => breakText[reason]).join(' ')}</span>
      <small>Sampled Re(z) range {rangeText(range)}.</small>
      <button type="button" aria-label={`Locate Snapshot ${index + 1} gap ${rangeIndex + 1} at Im(z) = ${imaginary}`}
        aria-pressed={selected} aria-controls={comparisonId}
        onClick={() => setSelection({ snapshot, imaginary, start: range.start, end: range.end })}>Locate gap {rangeIndex + 1}</button>
    </div>;
  };

  return <div data-testid="complex-map-family-snapshots">
    {snapshots.map((snapshot, index) => {
      const diagnostics = snapshotFeatures[index];
      const snapshotGaps = gaps?.[index];
      return <div key={index}>
        <p>{snapshotName(snapshot, index)}
          {diagnostics && ` · ${diagnostics.critical.length} critical points · ${diagnostics.branches.length} branch collisions`}{' '}
          <button type="button" onClick={() => restoreSnapshot(snapshot)}>Restore snapshot {index + 1}</button>
        </p>
        {!!snapshotGaps?.length && <ul aria-label={`Snapshot ${index + 1} preview gaps`} data-testid="complex-map-snapshot-preview-gaps">
          {snapshotGaps.map(({ imaginary, intervals }) => <li key={imaginary}>
            <strong>Gap at Im(z) = {imaginary}.</strong>{' '}
            {intervals.slice(0, 3).map((range, rangeIndex) => intervalRow(snapshot, index, imaginary, range, rangeIndex))}
            {intervals.length > 3 && <details>
              <summary>Show {intervals.length - 3} more ranges</summary>
              {intervals.slice(3).map((range, offset) => intervalRow(snapshot, index, imaginary, range, offset + 3))}
            </details>}
          </li>)}
        </ul>}
      </div>;
    })}
    <div id={comparisonId}>
      {selection && selectedRange && axis && <section className="complex-map-gap-comparison" aria-label="Saved gap comparison">
        <div className="complex-map-row"><strong>Compare gaps at Im(z) = {selection.imaginary}</strong>
          <button type="button" onClick={() => setSelection(null)}>Clear gap selection</button>
        </div>
        <p>Selected Snapshot {selectedIndex + 1} range {rangeText(selectedRange)}.</p>
        <div className="complex-map-gap-axis" aria-hidden="true"><span>{coordinate(axis.start)}</span><span>Re(z)</span><span>{coordinate(axis.end)}</span></div>
        {rows.map(({ snapshot, slice, index }) => {
          const domainStart = axis.percent(Math.min(snapshot.spec.uMin, snapshot.spec.uMax));
          const domainEnd = axis.percent(Math.max(snapshot.spec.uMin, snapshot.spec.uMax));
          return <div key={index} data-testid={`complex-map-gap-snapshot-${index + 1}`}>
            <p>{snapshotName(snapshot, index)}</p>
            {slice.state === 'unsampled' ? <small>This slice is outside the saved domain.</small> : slice.state === 'pending' ? <small>Preview evidence is unavailable.</small> : <>
              <div className="complex-map-gap-track" aria-hidden="true">
                {domainEnd > domainStart && <span className="complex-map-gap-domain" style={{left: `${domainStart}%`, width: `${domainEnd - domainStart}%`}} />}
                {slice.state === 'gaps' && slice.intervals.map((range, i) => {
                  const start = axis.percent(range.start), end = axis.percent(range.end);
                  return <span key={i} className="complex-map-gap-band" data-testid="complex-map-gap-band"
                    data-snapshot={index + 1} data-selected={index === selectedIndex && range === selectedRange}
                    data-from={range.start} data-to={range.end} style={{left: `${start}%`, width: `${end - start}%`}} />;
                })}
              </div>
              {slice.state === 'no-gap' && <small>No gap reported on this sampled slice.</small>}
              {slice.state === 'gaps' && <small>{slice.intervals.length} reported {slice.intervals.length === 1 ? 'range' : 'ranges'} on this slice.</small>}
            </>}
          </div>;
        })}
        {relation && <p aria-live="polite">{relation}</p>}
        {!peer && <small>Save another snapshot to compare this slice.</small>}
        <small>The bands show sampled ranges. Overlap alone does not establish a common cause.</small>
      </section>}
    </div>
  </div>;
}
