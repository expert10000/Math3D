import { useEffect, useRef, useState } from 'react';
import { COMPLEX_MAP_COMPARISON_MAX_BYTES, exportComplexMapComparisonFile, parseComplexMapComparisonFile } from '../math/complexMapComparisonFile';
import { FAMILY_TEMPLATES } from '../math/complexMapScience';
import type { ComplexMapSnapshot } from '../math/complexMapTasks';
import { downloadStudyBlob } from '../projects/studyComparisonExport';

type ImportState = {kind: 'idle'} | {kind: 'reading'} | {kind: 'ready'; snapshots: ComplexMapSnapshot[]}
  | {kind: 'error'; message: string} | {kind: 'notice'; message: string};

export function ComplexMapFamilyExchange({ snapshots, onOpen }: {
  snapshots: readonly ComplexMapSnapshot[];
  onOpen: (comparison: ComplexMapSnapshot[]) => void;
}) {
  const [state, setState] = useState<ImportState>({kind:'idle'});
  const readGeneration = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { readGeneration.current++; }, []);

  const readFile = async (file: File) => {
    const generation = ++readGeneration.current;
    setState({kind:'reading'});
    try {
      if (file.size > COMPLEX_MAP_COMPARISON_MAX_BYTES) throw new Error('The comparison file exceeds 16 KiB.');
      const comparison = parseComplexMapComparisonFile(await file.text());
      if (readGeneration.current === generation) setState({kind:'ready', snapshots:comparison});
    } catch (error) {
      if (readGeneration.current === generation) setState({kind:'error', message:error instanceof Error ? error.message : String(error)});
    }
  };

  const exportFile = () => {
    try {
      const text = exportComplexMapComparisonFile(snapshots);
      downloadStudyBlob(new Blob([text], {type:'application/json'}), 'math3d-family-comparison.json');
    } catch (error) {
      readGeneration.current++;
      setState({kind:'error', message:error instanceof Error ? error.message : String(error)});
    }
  };

  return <div className="complex-map-family-exchange">
    <div className="complex-map-row">
      <button type="button" disabled={!snapshots.length || state.kind === 'reading'} onClick={exportFile}>Export comparison</button>
      <button type="button" onClick={() => fileInput.current?.click()}>Open comparison</button>
      <input ref={fileInput} hidden type="file" accept=".json,application/json" aria-label="Complex family comparison file"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void readFile(file);
        }} />
    </div>
    {state.kind === 'reading' && <p role="status">Checking the comparison file…</p>}
    {state.kind === 'error' && <p role="alert">{state.message}</p>}
    {state.kind === 'notice' && <p role="status">{state.message}</p>}
    {state.kind === 'ready' && <div>
      <p>{state.snapshots.map(({family, parameter}) => `${FAMILY_TEMPLATES[family].label} at a=${parameter.toFixed(2)}`).join(' · ')}</p>
      <small>{snapshots.length > 0 ? 'Opening replaces the current comparison snapshots. ' : ''}Math3D will compute preview evidence from the saved settings.</small>
      <div className="complex-map-row">
        <button type="button" onClick={() => {
          onOpen(state.snapshots);
          setState({kind:'notice', message:'Comparison opened. See Tool overlays for preview status.'});
        }}>Open and recompute</button>
        <button type="button" onClick={() => setState({kind:'idle'})}>Cancel opening comparison</button>
      </div>
    </div>}
  </div>;
}
