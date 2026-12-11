import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComplexMapSweepSpec } from '../math/complexMapSweep';
import type { ComplexMapSourceAnalysisJob } from './useComplexMapSourceAnalysis';
import { complexMapAnalysisKey, complexMapAnalysisSource } from '../math/complexMapAnalysis';
import { complexMapSourceKey, type MapValue } from '../math/complexMapInspection';
import { DEFAULT_CONTOUR, DEFAULT_SERIES, parameterFamilySpec, parameterFamilyFeatures } from '../math/complexMapScience';
import { useComplexMapTask } from './useComplexMapTask';
import { restoreComplexMapSeries, type ComplexMapSnapshot, type ComplexMapTask, type ComplexMapTaskResult } from '../math/complexMapTasks';

const EMPTY_VISUALS:ComplexMapTaskResult<'overlays'>['visuals']={zLines:[],wLines:[],surfaceLines:[]};
const EMPTY_ERROR_TILES:ComplexMapTaskResult<'overlays'>['errorTiles']=[];

export function useComplexMapWorkbench(spec:ComplexMapSweepSpec,built:ComplexMapSweepSpec|null,active:boolean,onChange:(patch:Partial<ComplexMapSweepSpec>)=>void,analysisJob:ComplexMapSourceAnalysisJob){
  const analysis=analysisJob.analysis;
  const [tab,setTab]=useState<'map'|'contours'|'series'|'families'|'algebraic'>('map');
  const [contour,setContour]=useState(DEFAULT_CONTOUR),[series,setSeries]=useState(DEFAULT_SERIES);
  const [family,setFamily]=useState(0),[parameter,setParameter]=useState(1),[playing,setPlaying]=useState(false);
  const [snapshots,setSnapshots]=useState<ComplexMapSnapshot[]>([]);
  const [comparisonGeneration,setComparisonGeneration]=useState(0);
  const [equation,setEquation]=useState('w^3-w-z=0');
  const [authoring,setAuthoring]=useState(false);
  const [sessionMessage,setSessionMessage]=useState('');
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
  // Contours only need the built map and path. Global feature discovery can finish independently.
  const contourSource=useMemo(()=>built?complexMapAnalysisSource(built):null,[built]);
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
  return {toolJob,overlayJob,analysisState:analysisJob.state,analysisError:analysisJob.error,cancelSourceAnalysis:analysisJob.cancel,retrySourceAnalysis:analysisJob.retry,analysisGeneration:analysis?.generation??0,tab,setTab,contour,setContour,series,setSeries,family,setFamily,parameter,applyParameter,playing,setPlaying,snapshots,setSnapshots,canSaveSnapshot,saveSnapshot,restoreSnapshot,openComparison,snapshotFeatures,familyFeatures,equation,setEquation,authoring,setAuthoring,sessionMessage,setSessionMessage,contourResult,seriesResult,critical,discriminant,continuation,visuals,errorTiles,planeAction};
}
export type ComplexMapWorkbench=ReturnType<typeof useComplexMapWorkbench>;
