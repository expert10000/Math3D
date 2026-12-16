import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ComplexMapSweepSpec } from '../math/complexMapSweep';
import type { ComplexMapSourceAnalysisJob } from './useComplexMapSourceAnalysis';
import { complexMapAnalysisKey, complexMapAnalysisSource } from '../math/complexMapAnalysis';
import { complexMapSourceKey, type MapValue } from '../math/complexMapInspection';
import { DEFAULT_CONTOUR, DEFAULT_SERIES, MAX_PREIMAGE_POLYGON_VERTICES, parameterFamilySpec, parameterFamilyFeatures, type PreimageRegion } from '../math/complexMapScience';
import { useComplexMapTask } from './useComplexMapTask';
import { restoreComplexMapSeries, type ComplexMapSnapshot, type ComplexMapTask, type ComplexMapTaskResult } from '../math/complexMapTasks';
import type { ComplexAnalysisCommandAdapter } from '../math/complexCommandAdapter';
import { complexMapContourFromRecord, isNativeComplexMapContour, recordFromComplexMapContour, saveComplexMapContour } from '../math/complexMapSavedContours';

const EMPTY_VISUALS:ComplexMapTaskResult<'overlays'>['visuals']={zLines:[],wLines:[],surfaceLines:[]};
const EMPTY_ERROR_TILES:ComplexMapTaskResult<'overlays'>['errorTiles']=[];

export function useComplexMapWorkbench(spec:ComplexMapSweepSpec,built:ComplexMapSweepSpec|null,active:boolean,onChange:(patch:Partial<ComplexMapSweepSpec>)=>void,analysisJob:ComplexMapSourceAnalysisJob,commands:ComplexAnalysisCommandAdapter){
  const analysis=analysisJob.analysis;
  const [tab,setTab]=useState<'map'|'contours'|'series'|'families'|'algebraic'>('map');
  const [contour,setContour]=useState(DEFAULT_CONTOUR),[series,setSeries]=useState(DEFAULT_SERIES);
  const [family,setFamily]=useState(0),[parameter,setParameter]=useState(1),[playing,setPlaying]=useState(false);
  const [snapshots,setSnapshots]=useState<ComplexMapSnapshot[]>([]);
  const [comparisonGeneration,setComparisonGeneration]=useState(0);
  const [equation,setEquation]=useState('w^3-w-z=0');
  const [authoring,setAuthoring]=useState(false);
  const [sessionMessage,setSessionMessage]=useState('');
  const [savedContourSelection,setSavedContourSelection]=useState({commands,id:null as string|null,message:''});
  const [comparisonSelection, setComparisonSelection] = useState({ a: '', b: '' });
  const [preimageRequest, setPreimageRequest] = useState({ fields: { re: '0', im: '0' }, target: null as MapValue | null });
  const [locationRequest, setLocationRequest] = useState<string | null>(null);
  const [approachRequest, setApproachRequest] = useState<string | null>(null);
  const subscribeToDocument=useCallback((listener:()=>void)=>commands.subscribe(listener),[commands]);
  const readRevision=useCallback(()=>commands.revision(),[commands]);
  const contourDocumentRevision=useSyncExternalStore(subscribeToDocument,readRevision);
  const savedContours=useMemo(()=>commands.contours().filter(record=>complexMapContourFromRecord(record)),[commands,contourDocumentRevision]);
  const currentContourDocument=savedContourSelection.commands===commands;
  const openedContour=currentContourDocument?savedContours.find(record=>record.contourId===savedContourSelection.id):undefined;
  const contourDraft=useMemo(()=>recordFromComplexMapContour(contour),[contour]);

  useEffect(()=>{
    const first=commands.contours().find(isNativeComplexMapContour);
    setContour(first?complexMapContourFromRecord(first)??DEFAULT_CONTOUR:DEFAULT_CONTOUR);
    setAuthoring(false);
    setSavedContourSelection({commands,id:first?.contourId??null,message:''});
    setComparisonSelection({ a: '', b: '' });
    setPreimageRequest({ fields: { re: '0', im: '0' }, target: null });
    setLocationRequest(null);
    setApproachRequest(null);
  },[commands]);

  function openSavedContour(id:string) {
    const record=savedContours.find(item=>item.contourId===id);
    const next=record&&complexMapContourFromRecord(record);
    if(!next)return;
    setContour(next);
    setAuthoring(false);
    setSavedContourSelection({commands,id,message:''});
    setLocationRequest(null);
    setApproachRequest(null);
  }

  function saveContour(replace=false) {
    if(!contourDraft||authoring||!currentContourDocument||(replace&&!openedContour))return;
    try {
      const id=saveComplexMapContour(commands,contourDraft,replace?openedContour?.contourId:undefined);
      setSavedContourSelection({commands,id,message:replace?'Saved contour updated.':'Contour saved to the Project document.'});
    } catch(error) {
      setSavedContourSelection({commands,id:openedContour?.contourId??null,message:error instanceof Error?error.message:String(error)});
    }
  }

  const expectedFamily=useRef('');
  const applyParameter=(value:number,index=family)=>{
    setParameter(value);const next={...spec,...parameterFamilySpec(index,value)};
    expectedFamily.current=complexMapSourceKey(next);onChange(parameterFamilySpec(index,value));
  };
  const familySpec=parameterFamilySpec(family,parameter);
  const canSaveSnapshot=spec.inputMode===familySpec.inputMode&&spec.fExpr===familySpec.fExpr&&spec.mapMode===familySpec.mapMode&&spec.algebraicEquation===familySpec.algebraicEquation;
  const saveSnapshot=()=>{
    if(canSaveSnapshot&&built)setSnapshots(previous=>[...previous.slice(-1),{spec:{...built},parameter,family}]);
  };
  const restoreSnapshot=(snapshot:ComplexMapSnapshot)=>{
    setPlaying(false);
    setFamily(snapshot.family);
    setParameter(snapshot.parameter);
    expectedFamily.current=complexMapSourceKey(snapshot.spec);
    onChange({...snapshot.spec,algebraicEquation:snapshot.spec.algebraicEquation});
  };
  const openComparison=(comparison:ComplexMapSnapshot[])=>{
    setSnapshots(comparison);
    setComparisonGeneration(generation=>generation+1);
  };
  useEffect(()=>{
    if(!active||tab!=='families'||(expectedFamily.current&&complexMapSourceKey(spec)!==expectedFamily.current))setPlaying(false);
  },[active,tab,spec]);
  useEffect(()=>{
    if(!playing||!active||tab!=='families')return;
    const timer=window.setInterval(()=>applyParameter(parameter>=2?-2:Math.min(2,Number((parameter+.1).toFixed(2)))),900);
    return()=>window.clearInterval(timer);
  },[playing,active,tab,parameter,family,spec,onChange]);
  // Family previews use the saved inputs, even if the live map's analysis was cancelled.
  const familySource=snapshots[0]?.spec??built;
  // Hide old mathematical results while new inputs are waiting for a build.
  const contourSource=useMemo(()=>currentContourDocument&&built&&complexMapAnalysisKey(built)===complexMapAnalysisKey(spec)
    ?complexMapAnalysisSource(built):null,[built,spec,currentContourDocument]);
  const comparisonA = currentContourDocument ? savedContours.find(record => record.contourId === comparisonSelection.a) : undefined;
  const comparisonB = currentContourDocument ? savedContours.find(record => record.contourId === comparisonSelection.b) : undefined;
  const comparisonSupported = spec.mapMode === 'standard' && !spec.algebraicEquation;
  const comparisonTask = useMemo((): Extract<ComplexMapTask, { kind: 'contour-comparison' }> | null => {
    if (!active || tab !== 'contours' || !comparisonSupported || !contourSource || !comparisonA || !comparisonB || comparisonA === comparisonB) return null;
    const a = complexMapContourFromRecord(comparisonA);
    const b = complexMapContourFromRecord(comparisonB);
    return a && b ? { kind: 'contour-comparison', source: contourSource, a, b } : null;
  }, [active, tab, comparisonSupported, contourSource, comparisonA, comparisonB]);
  const comparisonKey = useMemo(() => comparisonTask
    ? JSON.stringify([comparisonSelection.a, comparisonSelection.b, comparisonTask]) : undefined,
  [comparisonSelection, comparisonTask]);
  const contourComparison = useComplexMapTask(comparisonTask, comparisonKey);
  const selectContourForComparison = (side: 'a' | 'b', id: string) =>
    setComparisonSelection(previous => ({ ...previous, [side]: id }));
  const savedRegion = useMemo((): PreimageRegion | null => {
    const saved = openedContour && complexMapContourFromRecord(openedContour);
    if (saved?.kind === 'circle') return { kind: 'circle', center: saved.center, radius: saved.radius };
    if (saved?.kind === 'polygon') return { kind: 'polygon', vertices: saved.vertices };
    return null;
  }, [openedContour]);
  const polygonTooLarge = savedRegion?.kind === 'polygon' && savedRegion.vertices.length > MAX_PREIMAGE_POLYGON_VERTICES;
  const sameSavedGeometry = savedRegion?.kind === 'circle'
    ? contourDraft?.kind === 'circle' && contourDraft.radius === savedRegion.radius
      && contourDraft.center?.re === savedRegion.center.re && contourDraft.center?.im === savedRegion.center.im
    // The draft record includes the closing vertex, while the editor's saved vertices omit it.
    : savedRegion?.kind === 'polygon' && !polygonTooLarge && contourDraft?.kind === 'polyline'
      && contourDraft.points.length === savedRegion.vertices.length + 1
      && savedRegion.vertices.every((point, i) => point.re === contourDraft.points[i].re && point.im === contourDraft.points[i].im);
  const preimageAvailability: 'map' | 'contour' | 'size' | 'draft' | 'build' | 'ready' = !comparisonSupported || spec.inputMode !== 'fz' ? 'map'
    : !savedRegion ? 'contour'
    : polygonTooLarge ? 'size'
    : !sameSavedGeometry || (savedRegion.kind === 'polygon' && authoring) ? 'draft'
    : !contourSource ? 'build' : 'ready';
  const preimageTarget = active && tab === 'contours' && preimageAvailability === 'ready' ? preimageRequest.target : null;
  const preimageTask: Extract<ComplexMapTask, {kind:'contour-preimages'}> | null =
    preimageTarget && contourSource && savedRegion
      ? { kind: 'contour-preimages', source: contourSource, region: savedRegion, target: preimageTarget }
      : null;
  const preimageJob = useComplexMapTask(preimageTask);
  const expectedCount = preimageJob.value?.count ?? 0;
  const locationKey = preimageTask && openedContour && expectedCount > 0
    ? JSON.stringify(['contour-preimage-locations', preimageJob.key, expectedCount, openedContour.contourId, contourDocumentRevision]) : null;
  const locationTask: Extract<ComplexMapTask, { kind: 'contour-preimage-locations' }> | null =
    locationKey && locationRequest === locationKey && preimageTask
      ? { ...preimageTask, kind: 'contour-preimage-locations', expectedCount } : null;
  const preimageLocations = useComplexMapTask(locationTask, locationKey ?? undefined);
  useEffect(() => { setLocationRequest(null); }, [locationKey]);
  function locatePreimages() {
    if (!locationKey) return;
    if (locationRequest === locationKey) preimageLocations.retry();
    else setLocationRequest(locationKey);
  }
  const approachInput: Extract<ComplexMapTask, { kind: 'contour-boundary-approach' }> | null =
    preimageTask?.region.kind === 'circle'
      ? { ...preimageTask, kind: 'contour-boundary-approach', region: preimageTask.region } : null;
  const approachKey = approachInput && openedContour
    ? JSON.stringify(['contour-boundary-approach', preimageJob.key, openedContour.contourId, contourDocumentRevision]) : null;
  const boundaryApproach = useComplexMapTask(approachKey && approachRequest === approachKey ? approachInput : null,
    approachKey ?? undefined);
  useEffect(() => { setApproachRequest(null); }, [approachKey]);
  function findBoundaryApproach() {
    if (!approachKey) return;
    if (approachRequest === approachKey) boundaryApproach.retry();
    else setApproachRequest(approachKey);
  }
  const editPreimageTarget = (part: 're' | 'im', value: string) =>
    setPreimageRequest(previous => ({ fields: { ...previous.fields, [part]: value }, target: null }));
  const setPreimageTarget = (target: MapValue) => {
    setLocationRequest(null);
    setApproachRequest(null);
    setPreimageRequest(previous => ({ ...previous, target }));
  };
  const source=tab==='families'?familySource:tab==='contours'?contourSource:analysis?.source??null;
  const toolTask:Extract<ComplexMapTask,{kind:'tools'}>|null=active&&source&&tab!=='map'?{kind:'tools',input:{source,tab,contour,series,snapshots:tab==='families'?snapshots:[]}}:null;
  const toolKey=toolTask&&tab==='families'?JSON.stringify([comparisonGeneration,toolTask])
    :toolTask&&tab==='contours'&&source?JSON.stringify([tab,complexMapAnalysisKey(source),contour]):undefined;
  const toolJob=useComplexMapTask(toolTask,toolKey);
  const contourResult=toolJob.value?.contourResult??null;
  const seriesResult=useMemo(()=>toolJob.value?.seriesData?restoreComplexMapSeries(toolJob.value.seriesData,series):null,[toolJob.value,series]);
  const critical=active&&analysis?analysis.critical:[];
  const discriminant=active&&analysis?analysis.discriminant:[];
  const continuation=toolJob.value?.continuation??null;
  const snapshotFeatures=toolJob.value?.snapshotFeatures??[];
  const familyFeatures=parameterFamilyFeatures(family,parameter);
  const overlayBase=built??(tab==='families'?familySource:null);
  const overlayJob=useComplexMapTask(active&&overlayBase&&tab!=='map'&&(toolJob.value||tab==='families')?{kind:'overlays',input:{built:overlayBase,tools:toolJob.value,series,tab,family}}:null,JSON.stringify([overlayBase,series,tab,family,toolJob.key,toolJob.state]));
  const visuals=overlayJob.value?.visuals??EMPTY_VISUALS;
  const errorTiles=overlayJob.value?.errorTiles??EMPTY_ERROR_TILES;
  const planeAction=(z:MapValue)=>{
    if(tab==='series'){setSeries(s=>({...s,center:z}));return true;}
    if((tab==='contours'||tab==='algebraic')&&authoring){setContour(s=>({...s,kind:'polygon',vertices:[...s.vertices,z]}));return true;}
    return false;
  };
  return {toolJob,overlayJob,analysisState:analysisJob.state,analysisError:analysisJob.error,cancelSourceAnalysis:analysisJob.cancel,retrySourceAnalysis:analysisJob.retry,analysisGeneration:analysis?.generation??0,tab,setTab,contour,setContour,series,setSeries,family,setFamily,parameter,applyParameter,playing,setPlaying,snapshots,setSnapshots,canSaveSnapshot,saveSnapshot,restoreSnapshot,openComparison,snapshotFeatures,familyFeatures,equation,setEquation,authoring,setAuthoring,sessionMessage,setSessionMessage,contourResult,seriesResult,critical,discriminant,continuation,visuals,errorTiles,planeAction,
    savedContours,openedContour,openSavedContour,saveContour,contourDocumentRevision,
    contourComparison, comparisonA, comparisonB, comparisonSupported, selectContourForComparison,
    preimageAvailability, preimageTarget, preimageTargetFields: preimageRequest.fields, editPreimageTarget, setPreimageTarget, preimageJob,
    preimageLocations, locatePreimages,
    boundaryApproach, findBoundaryApproach, boundaryApproachAvailable: approachKey !== null,
    canSaveContour:currentContourDocument&&contourDraft!==null&&!authoring,
    savedContourMessage:currentContourDocument?savedContourSelection.message:'',
  };
}
export type ComplexMapWorkbench=ReturnType<typeof useComplexMapWorkbench>;
