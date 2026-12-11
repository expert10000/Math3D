import { useEffect, useId, useState } from 'react';
import { FAMILY_TEMPLATES } from '../math/complexMapScience';
import { snapshotGapAxis, snapshotRangesOverlap, snapshotSliceAt, type SnapshotPreviewBreak, type SnapshotPreviewInterval } from '../math/complexMapSnapshotGaps';
import type { ComplexMapSnapshot } from '../math/complexMapTasks';
import type { ComplexMapWorkbench } from './useComplexMapWorkbench';
import { useComplexMapTask } from './useComplexMapTask';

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
type SliceRequest = { snapshots: ComplexMapSnapshot[]; imaginary: number };
type Workbench = Pick<ComplexMapWorkbench, 'snapshots' | 'snapshotFeatures' | 'overlayJob' | 'restoreSnapshot'>;

export function ComplexMapSnapshotComparisons({ workbench }: { workbench: Workbench }) {
  const { snapshots, snapshotFeatures, overlayJob, restoreSnapshot } = workbench;
  const [selection, setSelection] = useState<Selection | null>(null);
  const [sliceInput, setSliceInput] = useState('0');
  const [request, setRequest] = useState<SliceRequest | null>(null);
  const comparisonId = useId();
  const custom = request?.snapshots === snapshots ? request : null;
  useEffect(() => { if (request && request.snapshots !== snapshots) setRequest(null); }, [request, snapshots]);
  const sourcesReady = snapshots.length > 0 && snapshotFeatures.length === snapshots.length;
  const sliceJob = useComplexMapTask(custom && sourcesReady ? {
    kind: 'snapshot-slice', imaginary: custom.imaginary,
    sources: snapshotFeatures.map(({snapshot, branches}) => ({snapshot, branches})),
  } : null);
  const gaps = overlayJob.value?.snapshotGaps;
  const selectedIndex = selection ? snapshots.indexOf(selection.snapshot) : -1;
  const selectedSlice = selection && selectedIndex >= 0 ? gaps?.[selectedIndex]?.find(gap => gap.imaginary === selection.imaginary) : undefined;
  const selectedRange = selectedSlice?.intervals.find(range => range.start === selection?.start && range.end === selection.end);
  const selectionLost = !!selection && (selectedIndex < 0 || (!!gaps?.[selectedIndex] && !selectedRange));
  useEffect(() => { if (selectionLost) setSelection(null); }, [selectionLost]);

  const imaginary = custom ? sliceJob.value?.imaginary : selectedRange ? selection?.imaginary : undefined;
  const rows = imaginary === undefined ? [] : snapshots.map((snapshot, index) => {
    const evidence = sliceJob.value?.slices[index];
    const slice = custom && evidence === null ? {state:'unsampled'} as const
      : snapshotSliceAt(imaginary, snapshot.spec, custom ? (evidence ? [evidence] : undefined) : gaps?.[index]);
    return {snapshot, index, slice};
  });
  const allRanges = rows.flatMap(row => row.slice.state === 'gaps' ? row.slice.intervals : []);
  const sampledDomains = rows.filter(row => row.slice.state !== 'unsampled');
  const domains = (sampledDomains.length ? sampledDomains : rows).map(({snapshot:{spec}}) => ({start:Math.min(spec.uMin,spec.uMax), end:Math.max(spec.uMin,spec.uMax)}));
  const axis = rows.length ? snapshotGapAxis(allRanges.length ? allRanges : domains) : null;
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
        onClick={() => {
          setRequest(null);
          setSelection({ snapshot, imaginary, start: range.start, end: range.end });
        }}>Locate gap {rangeIndex + 1}</button>
    </div>;
  };

  return <div data-testid="complex-map-family-snapshots">
    {!!snapshots.length && <form className="complex-map-row" onSubmit={event => {
      event.preventDefault();
      const imaginary = Number(sliceInput);
      if (!sourcesReady || !sliceInput.trim() || !Number.isFinite(imaginary)) return;
      setSelection(null);
      if (custom?.imaginary === imaginary) sliceJob.retry();
      else setRequest({snapshots, imaginary});
    }}>
      <label>Comparison slice Im(z)<input type="number" step="any" required value={sliceInput} onChange={event => setSliceInput(event.target.value)} /></label>
      <button type="submit" disabled={!sourcesReady} aria-controls={comparisonId}>Analyze slice</button>
    </form>}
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
      {custom && !sliceJob.value && <div role="status" data-testid="complex-map-custom-slice-status" data-state={sliceJob.state}>
        {sliceJob.state === 'running' ? `Analyzing Im(z) = ${custom.imaginary}…` : sliceJob.state === 'cancelled' ? 'Slice analysis cancelled.' : sliceJob.error ?? 'Waiting for saved snapshot diagnostics.'}
        {sliceJob.state === 'running' && <button type="button" onClick={sliceJob.cancel}>Cancel slice analysis</button>}
        {(sliceJob.state === 'cancelled' || sliceJob.state === 'error') && <button type="button" onClick={sliceJob.retry}>Retry slice analysis</button>}
      </div>}
      {imaginary !== undefined && axis && <section className="complex-map-gap-comparison" aria-label="Saved gap comparison">
        <div className="complex-map-row"><strong>Compare gaps at Im(z) = {imaginary}</strong>
          <button type="button" onClick={() => {setSelection(null); setRequest(null);}}>{custom ? 'Clear slice comparison' : 'Clear gap selection'}</button>
        </div>
        {selectedRange && <p>Selected Snapshot {selectedIndex + 1} range {rangeText(selectedRange)}.</p>}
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
              {custom && slice.state === 'gaps' && <ul aria-label={`Snapshot ${index + 1} custom slice evidence`}>
                {slice.intervals.map((range, i) => <li key={i}>{rangeText(range)} · {range.reasons.map(reason => breakText[reason]).join(' ')}</li>)}
              </ul>}
            </>}
          </div>;
        })}
        {relation && <p aria-live="polite">{relation}</p>}
        {rows.length === 1 && <small>Save another snapshot to compare this slice.</small>}
        <small>The bands show sampled ranges. Overlap alone does not establish a common cause.</small>
      </section>}
    </div>
  </div>;
}
