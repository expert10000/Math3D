import { useEffect, useRef, useState } from "react";
import type { VolumeDataset } from "../scene/datasets";
import type {
  VolumeStreamRankedTile, VolumeStreamScan, VolumeStreamScanRequest, VolumeStreamSource, VolumeStreamTileRanking,
  VolumeStreamTriple,
} from "../../../src/shared/volumeStreaming";
import {
  STREAMED_REGION_EDGE, streamedMatchRegion, streamedRegionDataset, streamedThresholdRegionMeasures, validStreamTileRanking, VolumeRegionLoader,
} from "../volume/streamedRegion";
import {
  countStreamedTileAbove, MAX_SAVED_STREAM_RANKING_BYTES, readSavedStreamRanking, writeSavedStreamRanking,
  type SavedStreamRanking,
} from "../volume/savedStreamRanking";

const bytes=(count:number)=>`${(count/1024/1024).toLocaleString(undefined,{maximumFractionDigits:2})} MiB`;
const measureText=(value:number)=>value.toLocaleString(undefined,{maximumSignificantDigits:9});
type PendingScan = { request: VolumeStreamScanRequest; invalidated: boolean };
type RegionTarget = {
  origin: VolumeStreamTriple; size: VolumeStreamTriple; partial: boolean;
  recordedMatch?: { component: number; threshold: number; count: number };
};

function RankedStreamTiles({ ranking, disabled, inspect }: {
  ranking: VolumeStreamTileRanking; disabled: boolean; inspect: (tile: VolumeStreamRankedTile) => void;
}) {
  return <>
    <div>Showing {ranking.tiles.length} of {ranking.matchingTileCount.toLocaleString()} matching tiles</div>
    <ol style={{paddingInlineStart:16}}>
      {ranking.tiles.map((tile, index) => <li key={tile.origin.join(",")}>
        <strong>{tile.aboveCount.toLocaleString()} above threshold</strong>
        <div>File indices: {tile.origin.map((start,axis)=>
          `${"XYZ"[axis]} ${start}–${start+tile.size[axis]-1}`).join(", ")}</div>
        <button type="button" aria-label={`Inspect ranked region ${index + 1}`}
          disabled={disabled} onClick={()=>inspect(tile)}>Inspect region</button>
      </li>)}
    </ol>
  </>;
}

export function VolumeStreamingPanel({hidden,dataset,onLoad}:{hidden:boolean;dataset:VolumeDataset;onLoad?:(dataset:VolumeDataset)=>void}) {
  const [source,setSource]=useState<VolumeStreamSource|null>(null),[opening,setOpening]=useState(false),[busy,setBusy]=useState(false);
  const [origin,setOrigin]=useState<VolumeStreamTriple>([0,0,0]),[size,setSize]=useState<VolumeStreamTriple>([64,64,64]),[component,setComponent]=useState(0);
  const [message,setMessage]=useState("Open a RAW or NPY file, then load a bounded region.");
  const [thresholdTexts, setThresholdTexts] = useState(["0"]);
  const [locateMatches, setLocateMatches] = useState(false);
  const [rankTiles, setRankTiles] = useState(false);
  const [countIsoEdges, setCountIsoEdges] = useState(false);
  const [measureThresholdRegion, setMeasureThresholdRegion] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [scanProgress, setScanProgress] = useState(0);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanResult, setScanResult] = useState<VolumeStreamScan | null>(null);
  const [savedRanking, setSavedRanking] = useState<SavedStreamRanking | null>(null);
  const [rankingNotice, setRankingNotice] = useState("");
  const rankingInput = useRef<HTMLInputElement>(null), rankingRead = useRef(0);
  const sourceRef=useRef<VolumeStreamSource|null>(null),loaderRef=useRef<VolumeRegionLoader|null>(null),generation=useRef(0);
  const pendingRef=useRef<{dataset:VolumeDataset; fromScan:boolean}|null>(null);
  const pendingScanRef = useRef<PendingScan | null>(null);
  const currentDatasetRef=useRef(dataset);currentDatasetRef.current=dataset;
  useEffect(()=>()=>{generation.current++;pendingRef.current=null;pendingScanRef.current=null;loaderRef.current?.dispose();loaderRef.current=null;
    if(sourceRef.current)void window.volumeStream?.close(sourceRef.current.id);sourceRef.current=null;},[]);
  useEffect(() => window.volumeStream?.onScanProgress(progress => {
    const pending = pendingScanRef.current;
    if (!pending || pending.invalidated || pending.request.requestId !== progress.requestId ||
        pending.request.sourceId !== progress.sourceId) return;
    setScanProgress(progress.bytesRead / progress.payloadBytes);
  }), []);
  useEffect(()=>{
    if(pendingRef.current&&pendingRef.current.dataset!==dataset){loaderRef.current?.cancel();setMessage("Active Volume changed. Pending region load cancelled.");}
  },[dataset]);
  const invalidate=()=>{if(pendingRef.current){loaderRef.current?.cancel();setMessage("Region settings changed. Pending load cancelled.");}};
  const cancelScan = (reason: string) => {
    const pending = pendingScanRef.current;
    if (!pending || pending.invalidated) return;
    pending.invalidated = true;
    setScanMessage(reason);
    const { sourceId, requestId } = pending.request;
    void window.volumeStream?.cancel(sourceId, requestId).catch(() => {});
  };
  const clearSavedRanking = () => {
    rankingRead.current++;
    setSavedRanking(null);
    setRankingNotice("");
  };
  const openSource=async()=>{
    const api=window.volumeStream;if(!api)return;
    rankingRead.current++;
    const token=++generation.current;setOpening(true);setMessage("Opening file metadata…");
    try {
      const response=await api.open();
      if(token!==generation.current){if(response.ok)void api.close(response.value.id);return;}
      if(!response.ok){setMessage(response.error);return;}
      sourceRef.current=response.value;setSource(response.value);setOrigin([0,0,0]);setComponent(0);
      setScanResult(null);setScanMessage("");
      clearSavedRanking();
      if(response.value.tileRanking.tileCount>response.value.tileRanking.maxTiles)setRankTiles(false);
      if(response.value.metadata.centering!=="cell")setMeasureThresholdRegion(false);
      setSize(response.value.metadata.dimensions.map(n=>Math.min(64,n)) as VolumeStreamTriple);
      setMessage("File opened. Choose a region and load it for viewing.");
    } catch(error){if(token===generation.current)setMessage(`Open failed: ${String(error)}`);}
    finally{if(token===generation.current)setOpening(false);}
  };
  const closeSource=async()=>{
    const token=++generation.current;
    loaderRef.current?.cancel();cancelScan("Whole-file scan cancelled.");
    const current=sourceRef.current;sourceRef.current=null;setSource(null);setScanResult(null);
    clearSavedRanking();
    if(current)await window.volumeStream?.close(current.id);
    if(token===generation.current)setMessage("File closed. The loaded region remains available.");
  };
  const invalidateScanSettings = (reason: string) => {
    if (pendingScanRef.current) cancelScan(reason);
    else setScanMessage("");
    if (pendingRef.current?.fromScan) invalidate();
    setScanResult(null);
    clearSavedRanking();
  };
  const changeThresholds = (values: string[]) => {
    invalidateScanSettings("Thresholds changed. Whole-file scan cancelled.");
    setThresholdTexts(values);
  };
  const thresholds = thresholdTexts.map(text => text.trim() ? Number(text) : NaN);
  const thresholdError = !thresholds.every(Number.isFinite) ? "Enter a finite value for each threshold."
    : new Set(thresholds).size !== thresholds.length ? "Threshold values must be distinct." : "";
  const rankingUnavailable = source && source.tileRanking.tileCount > source.tileRanking.maxTiles;
  const scan = async () => {
    const api = window.volumeStream, current = sourceRef.current;
    if (!api || !current || pendingScanRef.current || pendingRef.current || thresholdError ||
        (rankTiles && rankingUnavailable) || ((rankTiles || countIsoEdges || measureThresholdRegion) && thresholds.length !== 1)) return;
    const request = { sourceId: current.id, requestId: crypto.randomUUID(), component, thresholds, locateMatches,
      rankTiles, countIsoEdges, measureThresholdRegion };
    const pending: PendingScan = { request, invalidated: false };
    pendingScanRef.current = pending;
    clearSavedRanking();
    setScanResult(null);setScanProgress(0);setScanBusy(true);setScanMessage("Scanning whole file…");
    const isCurrent = () => pendingScanRef.current === pending && !pending.invalidated && sourceRef.current?.id === current.id;
    try {
      const response = await api.scan(request);
      if (!isCurrent()) return;
      if (!response.ok) { setScanMessage(response.error); return; }
      const result = response.value;
      const countsMatch = result.counts.length === request.thresholds.length && result.counts.every((row, index) => {
        if (row.threshold !== request.thresholds[index]) return false;
        if (!request.locateMatches) return row.aboveBounds === undefined;
        if (!row.aboveBounds) return row.aboveCount === 0 && row.aboveBounds === null;
        return row.aboveCount > 0 && streamedMatchRegion(current.metadata.dimensions, row.aboveBounds) !== null;
      });
      const rankingMatches = request.rankTiles
        ? countsMatch && result.tileRanking && validStreamTileRanking(current, result.tileRanking, result.counts[0].aboveCount)
        : result.tileRanking === undefined;
      const iso = result.isoCrossings;
      const isoMatches = request.countIsoEdges ? iso && iso.axisCounts.length === 3 &&
        iso.axisCounts.every(count => Number.isSafeInteger(count) && count >= 0) &&
        iso.crossingEdgeCount === iso.axisCounts.reduce((sum, count) => sum + count, 0)
        : iso === undefined;
      if (result.sourceId !== request.sourceId || result.requestId !== request.requestId ||
          result.component !== request.component || !countsMatch || !rankingMatches || !isoMatches ||
          !!result.thresholdRegion !== request.measureThresholdRegion ||
          result.versionToken !== current.versionToken) {
        setScanMessage("Whole-file scan result did not match the source or settings.");
        return;
      }
      if (result.thresholdRegion && !streamedThresholdRegionMeasures(current.metadata, result.thresholdRegion, result.counts[0].aboveCount)) {
        setScanMessage("Threshold-region measures cannot be represented for this Volume grid transform.");
        return;
      }
      setScanResult(result);setScanMessage("Whole-file scan complete.");
    } catch (error) {
      if (isCurrent()) setScanMessage(`Whole-file scan failed: ${String(error)}`);
    } finally {
      if (pendingScanRef.current === pending) { pendingScanRef.current = null; setScanBusy(false); }
    }
  };
  const openRanking = async (file: File) => {
    const current = sourceRef.current;
    if (!current || opening || pendingRef.current || pendingScanRef.current) return;
    const read = ++rankingRead.current;
    const isCurrent = () => read === rankingRead.current && sourceRef.current?.id === current.id;
    try {
      if (file.size > MAX_SAVED_STREAM_RANKING_BYTES) throw new Error("The hotspot ranking file exceeds 64 KiB.");
      const text = await file.text();
      if (!isCurrent()) return;
      const record = readSavedStreamRanking(text, current);
      setComponent(record.component);
      setThresholdTexts([String(record.threshold)]);
      setRankTiles(true);
      setLocateMatches(false);
      setScanResult(null);
      setScanMessage("");
      setSavedRanking(record);
      setRankingNotice("");
    } catch (error) {
      if (isCurrent()) setRankingNotice(error instanceof Error ? error.message : String(error));
    }
  };
  const saveRanking = () => {
    const current = sourceRef.current;
    if (!current || !scanResult) return;
    try {
      const url = URL.createObjectURL(new Blob([writeSavedStreamRanking(current, scanResult)], {type:"application/json"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = "math3d-volume-hotspot-ranking.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setRankingNotice(error instanceof Error ? error.message : String(error)); }
  };
  const load=async(target?:RegionTarget)=>{
    const api=window.volumeStream,current=sourceRef.current;
    if(!api||!current||!onLoad||opening||pendingRef.current||pendingScanRef.current)return;
    rankingRead.current++;
    const region=target??{origin,size};
    const token=generation.current,pending={dataset,fromScan:!!target};pendingRef.current=pending;
    setBusy(true);setMessage(target?.partial?"Reading a partial view around the first match…":"Reading region…");
    const loader=loaderRef.current??=new VolumeRegionLoader(api);
    try {
      const response=await loader.load({sourceId:current.id,requestId:crypto.randomUUID(),origin:[...region.origin],size:[...region.size],
        component:target?.recordedMatch?.component??component});
      if(token!==generation.current||pendingRef.current!==pending)return;
      if(!response.ok){
        if(target&&!response.cancelled){setScanResult(null);clearSavedRanking();}
        setMessage(response.error);return;
      }
      if(currentDatasetRef.current!==pending.dataset){setMessage("Active Volume changed. Region result withheld.");return;}
      const next=streamedRegionDataset(current,response.value);
      const recorded=target?.recordedMatch;
      if (recorded && countStreamedTileAbove(next.grid.scalars, recorded.threshold) !== recorded.count) {
        setMessage("The tile count differs from the saved ranking. The current view is still open.");
        return;
      }
      onLoad(next);
      if(target){setOrigin(region.origin);setSize(region.size);}
      const scope=target?.partial?"Partial view around the first match. ":recorded?"Saved tile count verified. ":"";
      setMessage(`Loaded ${region.size.join(" × ")} region (${bytes(next.grid.scalars.byteLength)}). ${scope}Analysis and export cover this region only.`);
    } catch(error){if(token===generation.current)setMessage(`Region load failed: ${String(error)}`);}
    finally{if(pendingRef.current===pending){pendingRef.current=null;setBusy(false);}}
  };
  const valid=source&&size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=STREAMED_REGION_EDGE&&Number.isSafeInteger(origin[i])&&origin[i]>=0&&origin[i]+n<=source.metadata.dimensions[i]);
  const physicalRegion = source && scanResult?.thresholdRegion
    ? streamedThresholdRegionMeasures(source.metadata, scanResult.thresholdRegion, scanResult.counts[0].aboveCount) : null;
  const neighborRead = scanResult?.isoCrossings ?? scanResult?.thresholdRegion;
  return <div hidden={hidden}><section data-testid="volume-streaming-panel" style={{border:"1px solid #d8e2ef",borderRadius:10,padding:12,display:"grid",gap:9}}>
    <strong>File-backed regions</strong>
    <span style={{fontSize:11}}>View large RAW and C-order NPY files by loading regions of up to {STREAMED_REGION_EDGE} samples per axis.</span>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      <button type="button" data-testid="volume-stream-open" disabled={!window.volumeStream||opening||busy||scanBusy} onClick={()=>void openSource()}>Open streamed file…</button>
      {source&&<button type="button" onClick={()=>void closeSource()}>Close file</button>}
      {busy&&<button type="button" data-testid="volume-stream-cancel" onClick={()=>{loaderRef.current?.cancel();setMessage("Cancelling region load…");}}>Cancel load</button>}
    </div>
    {!window.volumeStream&&<span style={{fontSize:11}}>File-backed region reads are available in the desktop app.</span>}
    {source&&<>
      <div data-testid="volume-stream-source" style={{fontSize:11,overflowWrap:"anywhere"}}>{source.fileName} · {source.metadata.dimensions.join(" × ")} · {bytes(source.byteLength)} on disk</div>
      <label style={{display:"grid",gap:4,fontSize:11}}>Source component<select aria-label="Streamed Volume component" value={component} disabled={opening} onChange={event=>{
        invalidate();cancelScan("Source component changed. Whole-file scan cancelled.");setScanResult(null);clearSavedRanking();setComponent(Number(event.target.value));
      }}>
        {Array.from({length:source.metadata.components},(_,i)=><option key={i} value={i}>Component {i+1} of {source.metadata.components}</option>)}
      </select></label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}>
        {([0,1,2] as const).map(axis=><label key={axis} style={{display:"grid",gap:3,fontSize:11}}>Start {"XYZ"[axis]} (index)
          <input type="number" aria-label={`Stream region start ${"XYZ"[axis]}`} min={0} max={source.metadata.dimensions[axis]-1} value={origin[axis]} onChange={event=>{invalidate();setOrigin(previous=>previous.map((n,i)=>i===axis?Number(event.target.value):n) as VolumeStreamTriple);}} style={{width:"100%",minWidth:0}} />
        </label>)}
        {([0,1,2] as const).map(axis=><label key={axis} style={{display:"grid",gap:3,fontSize:11}}>Size {"XYZ"[axis]}
          <input type="number" aria-label={`Stream region size ${"XYZ"[axis]}`} min={1} max={STREAMED_REGION_EDGE} value={size[axis]} onChange={event=>{invalidate();setSize(previous=>previous.map((n,i)=>i===axis?Number(event.target.value):n) as VolumeStreamTriple);}} style={{width:"100%",minWidth:0}} />
        </label>)}
      </div>
      {!valid&&<span style={{fontSize:11}}>Region must fit the file dimensions; each size must be from 1 to {STREAMED_REGION_EDGE}.</span>}
      <button type="button" data-testid="volume-stream-load" disabled={!valid||busy||scanBusy||opening||!onLoad} onClick={()=>void load()}>Load region</button>
      <strong style={{fontSize:11}}>The Analysis inspector, isosurfaces and exports use the loaded region.</strong>
      <section aria-label="Whole-file scan" style={{display:"grid",gap:6,borderTop:"1px solid #d8e2ef",paddingTop:8,fontSize:11}}>
        {thresholdTexts.map((value, index) => (
          <div key={index} style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
            <label>Threshold{thresholdTexts.length > 1 ? ` ${index + 1}` : ""} ({source.metadata.valueUnits}){" "}
              <input type="number" step="any" aria-label={index === 0 ? "Whole-file scan threshold" : `Whole-file scan threshold ${index + 1}`}
                value={value} onChange={event=>changeThresholds(thresholdTexts.map((previous, i) => i === index ? event.target.value : previous))} />
            </label>
            {index > 0 && <button type="button" aria-label={`Remove threshold ${index + 1}`}
              onClick={()=>changeThresholds(thresholdTexts.filter((_, i) => i !== index))}>Remove</button>}
          </div>
        ))}
        {thresholdError && <span>{thresholdError}</span>}
        <label><input type="checkbox" checked={locateMatches} onChange={event=>{
          invalidateScanSettings("Match location changed. Whole-file scan cancelled.");
          setLocateMatches(event.target.checked);
        }} /> Locate matches above each threshold</label>
        <label><input type="checkbox" checked={rankTiles} disabled={!!rankingUnavailable || thresholdTexts.length !== 1}
          onChange={event=>{
            invalidateScanSettings("Region ranking changed. Whole-file scan cancelled.");
            setRankTiles(event.target.checked);
          }} /> Rank matching regions</label>
        <label><input type="checkbox" checked={countIsoEdges} disabled={thresholdTexts.length !== 1}
          onChange={event=>{
            invalidateScanSettings("Iso counting changed. Whole-file scan cancelled.");
            setCountIsoEdges(event.target.checked);
          }} /> Count iso crossings</label>
        <label><input type="checkbox" checked={measureThresholdRegion}
          disabled={source.metadata.centering!=="cell" || thresholdTexts.length!==1} onChange={event=>{
            invalidateScanSettings("Threshold region measurement changed. Whole-file scan cancelled.");
            setMeasureThresholdRegion(event.target.checked);
          }} /> Measure threshold region</label>
        {source.metadata.centering!=="cell" && <span>Threshold-region measures require cell-centered samples.</span>}
        {source.metadata.centering==="cell" && thresholdTexts.length>1 && <span>Use one threshold to measure a region.</span>}
        {rankingUnavailable
          ? <span>Region ranking supports up to {source.tileRanking.maxTiles.toLocaleString()} tiles.</span>
          : thresholdTexts.length > 1 && <span>Use one threshold to rank matching regions.</span>}
        {thresholdTexts.length > 1 && <span>Use one threshold to count iso crossings.</span>}
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <button type="button" disabled={rankTiles || countIsoEdges || measureThresholdRegion || thresholdTexts.length >= source.maxScanThresholds}
            onClick={()=>changeThresholds([...thresholdTexts, ""])}>Add threshold</button>
          <button type="button" data-testid="volume-stream-scan" disabled={busy||scanBusy||opening||!!thresholdError} onClick={()=>void scan()}>Scan whole file</button>
          <button type="button" disabled={busy||scanBusy||opening} onClick={()=>rankingInput.current?.click()}>Open saved ranking…</button>
          <input ref={rankingInput} hidden type="file" accept=".json,application/json" aria-label="Saved hotspot ranking file"
            onChange={event=>{
              const file=event.currentTarget.files?.[0];
              event.currentTarget.value="";
              if(file)void openRanking(file);
            }} />
          {scanBusy && <button type="button" data-testid="volume-stream-scan-cancel" onClick={()=>cancelScan("Whole-file scan cancelled.")}>Cancel scan</button>}
        </div>
        {scanBusy && <progress aria-label="Whole-file scan progress" max={1} value={scanProgress} style={{width:"100%"}} />}
        <div role="status" data-testid="volume-stream-scan-status">{scanMessage}</div>
        {rankingNotice&&<div role="alert" data-testid="volume-stream-ranking-notice">{rankingNotice}</div>}
        {savedRanking&&<section aria-label="Recorded hotspot ranking" data-testid="volume-stream-saved-ranking">
          <strong>Recorded hotspot ranking</strong>
          <div>{source.fileName} · Component {savedRanking.component+1} of {source.metadata.components} · Threshold {savedRanking.threshold} {source.metadata.valueUnits}</div>
          <div>Open a tile to check its count against the source.</div>
          <section aria-label="Ranked matching regions">
            <RankedStreamTiles ranking={savedRanking.ranking} disabled={busy||scanBusy||opening||!onLoad}
              inspect={tile=>void load({...tile,partial:false,
                recordedMatch:{component:savedRanking.component,threshold:savedRanking.threshold,count:tile.aboveCount}})} />
          </section>
        </section>}
        {scanResult && <div data-testid="volume-stream-scan-result">
          <div><strong>Whole-file result</strong> · {source.fileName} · Component {scanResult.component + 1} of {source.metadata.components}</div>
          <div>{source.metadata.dimensions.join(" × ")}{scanResult.counts.length === 1 &&
            ` · Threshold ${scanResult.counts[0].threshold} ${source.metadata.valueUnits}`}</div>
          <div>Finite / missing: {scanResult.finiteCount.toLocaleString()} / {scanResult.missingCount.toLocaleString()}</div>
          <div>Range: {scanResult.minimum === null ? "No finite samples" : `${scanResult.minimum} to ${scanResult.maximum} ${source.metadata.valueUnits}`}</div>
          {scanResult.counts.length === 1
            ? <div>Below / equal / above: {scanResult.counts[0].belowCount.toLocaleString()} / {scanResult.counts[0].equalCount.toLocaleString()} / {scanResult.counts[0].aboveCount.toLocaleString()}</div>
            : <div style={{overflowX:"auto"}}>
              <table aria-label="Whole-file threshold counts" style={{width:"100%",textAlign:"right"}}>
                <thead><tr><th scope="col">Threshold ({source.metadata.valueUnits})</th><th scope="col">Below</th><th scope="col">Equal</th><th scope="col">Above</th></tr></thead>
                <tbody>{scanResult.counts.map(row => (
                  <tr key={row.threshold}>
                    <th scope="row">{String(row.threshold)}</th>
                    <td>{row.belowCount.toLocaleString()}</td><td>{row.equalCount.toLocaleString()}</td><td>{row.aboveCount.toLocaleString()}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
          {locateMatches && <ul aria-label="Above-threshold sample bounds" style={{paddingInlineStart:16}}>
            {scanResult.counts.map(({threshold,aboveBounds}) => {
              const target=aboveBounds&&streamedMatchRegion(source.metadata.dimensions,aboveBounds);
              return <li key={threshold}>
                <strong>Above {threshold} {source.metadata.valueUnits}</strong>
                {aboveBounds&&target
                  ? <>
                    <div>File indices: {aboveBounds.min.map((start,axis)=>
                      `${"XYZ"[axis]} ${start}–${aboveBounds.max[axis]}`).join(", ")}</div>
                    {target.partial&&<div>Partial view around first match at ({aboveBounds.first.join(", ")})</div>}
                    <button type="button" aria-label={`Inspect matches above ${threshold} ${source.metadata.valueUnits}`}
                      disabled={busy||scanBusy||opening||!onLoad} onClick={()=>void load(target)}>Inspect matches</button>
                  </>
                  : <div>No samples above this threshold.</div>}
              </li>;
            })}
          </ul>}
          {scanResult.tileRanking && <section aria-label="Ranked matching regions">
            <RankedStreamTiles ranking={scanResult.tileRanking} disabled={busy||scanBusy||opening||!onLoad}
              inspect={tile=>void load({...tile,partial:false})} />
            <button type="button" disabled={busy||scanBusy||opening} onClick={saveRanking}>Save ranking</button>
          </section>}
          {scanResult.isoCrossings && <section aria-label="Whole-file iso crossings" data-testid="volume-stream-iso-crossings">
            <strong>Iso crossings: {scanResult.isoCrossings.crossingEdgeCount.toLocaleString()}</strong>
            <div>{scanResult.isoCrossings.axisCounts.map((count, axis) =>
              `${"XYZ"[axis]}: ${count.toLocaleString()}`).join(" · ")}</div>
          </section>}
          {physicalRegion && <section aria-label="Whole-file threshold region" data-testid="volume-stream-threshold-region">
            <strong>Threshold region · strictly above</strong>
            <div>Volume: {measureText(physicalRegion.physicalVolume)} {source.metadata.positionUnits}³</div>
            <div>Total exposed face area: {measureText(physicalRegion.totalArea)} {source.metadata.positionUnits}²</div>
            <div>Against known unselected cells: {measureText(physicalRegion.knownArea)} {source.metadata.positionUnits}²</div>
            <div>Against missing samples: {measureText(physicalRegion.missingArea)} {source.metadata.positionUnits}²</div>
            <div>At file exterior: {measureText(physicalRegion.exteriorArea)} {source.metadata.positionUnits}²</div>
          </section>}
          <details><summary>Scan provenance</summary>
            <div style={{overflowWrap:"anywhere"}}>Source version: {scanResult.versionToken}</div>
            <div>Read {scanResult.bytesRead} bytes · largest read {scanResult.maxReadBytes} bytes · voxel bytes returned 0</div>
            {scanResult.tileRanking && <div>Tile counters: {scanResult.tileRanking.counterBytes} bytes</div>}
            {neighborRead && <div>Neighbor reads: {neighborRead.neighborBytesRead} bytes · read scratch: {neighborRead.scratchBytes} bytes</div>}
          </details>
        </div>}
      </section>
      {dataset.streamed?.source.id===source.id&&<details style={{fontSize:11}}><summary>Loaded region read diagnostics</summary>
        <div data-testid="volume-stream-read-diagnostics">Read {dataset.streamed.bytesRead} bytes · largest read {dataset.streamed.maxReadBytes} bytes · resident scalar view {dataset.grid.scalars.byteLength} bytes.</div>
      </details>}
    </>}
    <div role="status" data-testid="volume-stream-status" style={{fontSize:11}}>{message}</div>
  </section></div>;
}
