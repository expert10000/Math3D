import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComplexMapSweepSpec } from '../math/complexMapSweep';
import type { ComplexMapSourceAnalysisJob } from './useComplexMapSourceAnalysis';
import { createComplexMapInspector, complexMapSourceKey, embedComplexMapValue, type MapValue } from '../math/complexMapInspection';
import { analyzeContour, computeComplexSeries, DEFAULT_CONTOUR, DEFAULT_SERIES, findComplexCriticalPoints, parameterFamilySpec, parameterFamilyFeatures } from '../math/complexMapScience';
import { continueAlgebraicPath, findAlgebraicDiscriminant } from '../math/complexAlgebraic';

export function useComplexMapWorkbench(spec:ComplexMapSweepSpec,built:ComplexMapSweepSpec|null,active:boolean,onChange:(patch:Partial<ComplexMapSweepSpec>)=>void,analysisJob:ComplexMapSourceAnalysisJob){
  const analysis=analysisJob.analysis;
  const [tab,setTab]=useState<'map'|'contours'|'series'|'families'|'algebraic'>('map');
  const [contour,setContour]=useState(DEFAULT_CONTOUR),[series,setSeries]=useState(DEFAULT_SERIES);
  const [family,setFamily]=useState(0),[parameter,setParameter]=useState(1),[playing,setPlaying]=useState(false);
  const [snapshots,setSnapshots]=useState<{spec:ComplexMapSweepSpec;parameter:number;family:number}[]>([]);
  const [equation,setEquation]=useState('w^3-w-z=0');
  const [authoring,setAuthoring]=useState(false);
  const [sessionMessage,setSessionMessage]=useState('');
  const expectedFamily=useRef('');
  const applyParameter=(value:number,index=family)=>{
    setParameter(value);const next={...spec,...parameterFamilySpec(index,value)};
    expectedFamily.current=complexMapSourceKey(next);onChange(parameterFamilySpec(index,value));
  };
  useEffect(()=>{
    if(!active||tab!=='families'||(expectedFamily.current&&complexMapSourceKey(spec)!==expectedFamily.current))setPlaying(false);
  },[active,tab,spec]);
  useEffect(()=>{
    if(!playing||!active||tab!=='families')return;
    const timer=window.setInterval(()=>applyParameter(parameter>=2?-2:Math.min(2,Number((parameter+.1).toFixed(2)))),900);
    return()=>window.clearInterval(timer);
  },[playing,active,tab,parameter,family,spec,onChange]);
  const inspector=useMemo(()=>built?createComplexMapInspector(built):null,[built]);
  const source=analysis?.source??null;
  const contourResult=useMemo(()=>active&&source&&(tab==='contours'||tab==='algebraic')?analyzeContour(source,contour):null,[active,source,tab,contour]);
  const seriesResult=useMemo(()=>active&&source&&tab==='series'?computeComplexSeries(source,series):null,[active,source,tab,series]);
  const critical=active&&analysis?analysis.critical:[];
  const discriminant=active&&analysis?analysis.discriminant:[];
  const algebraic=analysis?.algebraic??null;
  const continuation=useMemo(()=>tab==='algebraic'&&algebraic&&contourResult?continueAlgebraicPath(algebraic,contourResult.path):null,[tab,algebraic,contourResult]);
  const snapshotFeatures=useMemo(()=>snapshots.map(snapshot=>{
    const compiled=createComplexMapInspector(snapshot.spec);
    return {snapshot,critical:findComplexCriticalPoints(snapshot.spec),branches:compiled.algebraic?findAlgebraicDiscriminant(compiled.algebraic,snapshot.spec):[]};
  }),[snapshots]);
  const familyFeatures=parameterFamilyFeatures(family,parameter);
  type PlaneLine={points:MapValue[];color:string;dashed?:boolean};
  const visuals=useMemo(()=>{
    const zLines:PlaneLine[]=[],wLines:PlaneLine[]=[],surfaceLines:{x:number;y:number;z:number}[][]=[];
    const project=(path:MapValue[],mask?:(MapValue|null)[])=>{
      if(!inspector)return;
      const components=built?.outputMode==='both'?2:1;
      for(let component=0;component<components;component++){
        let line:{x:number;y:number;z:number}[]=[];
        for(let i=0;i<path.length;i++){const z=path[i],p=mask&&!mask[i]?null:inspector.evaluate(z.re,z.im)?.points[component];if(p)line.push(p);else{if(line.length>1)surfaceLines.push(line);line=[];}}
        if(line.length>1)surfaceLines.push(line);
      }
    };
    if(contourResult){
      zLines.push({points:contourResult.path,color:'#db2777'});project(contourResult.path,contourResult.mapped);
      let line:MapValue[]=[];for(const w of contourResult.mapped){if(w)line.push(w);else{if(line.length>1)wLines.push({points:line,color:'#db2777'});line=[];}}if(line.length>1)wLines.push({points:line,color:'#db2777'});
    }
    if(continuation&&built){wLines.length=0;surfaceLines.length=0;continuation.tracks.forEach((points,i)=>{
      wLines.push({points,color:['#db2777','#16a34a','#7c3aed','#ea580c','#0284c7','#64748b'][i]});
      for(let component=0;component<(built.outputMode==='both'?2:1);component++)surfaceLines.push(points.map((w,j)=>embedComplexMapValue(built,continuation.path[j].re,continuation.path[j].im,w).points[component]));
    });}
    if(seriesResult&&!seriesResult.error){
      const circle=(r:number)=>Array.from({length:129},(_,i)=>({re:series.center.re+r*Math.cos(i/128*2*Math.PI),im:series.center.im+r*Math.sin(i/128*2*Math.PI)}));
      zLines.push({points:circle(series.radius),color:'#7c3aed'});
      if(seriesResult.inner>0)zLines.push({points:circle(seriesResult.inner),color:'#dc2626',dashed:true});
      if(Number.isFinite(seriesResult.outer))zLines.push({points:circle(seriesResult.outer),color:'#15803d',dashed:true});
      const circlePath=circle(series.radius*.65),approx=circlePath.map(z=>seriesResult.evaluate(z));
      if(approx.every(v=>v)&&built){wLines.push({points:approx as MapValue[],color:'#7c3aed'});for(let component=0;component<(built.outputMode==='both'?2:1);component++)surfaceLines.push(circlePath.map((z,i)=>embedComplexMapValue(built,z.re,z.im,approx[i]!).points[component]));}
    }
    if(tab==='families'){
      for(const field of ['zeros','branches','criticalValues'] as const)for(let branch=0;branch<2;branch++){
        let line:MapValue[]=[];const lines=field==='criticalValues'?wLines:zLines;
        for(let i=0;i<=80;i++){const value=parameterFamilyFeatures(family,-2+i/20)[field][branch];if(value&&Math.hypot(value.re,value.im)<1e3)line.push(value);else{if(line.length>1)lines.push({points:line,color:field==='zeros'?'#15803d':field==='branches'?'#7c3aed':'#ea580c',dashed:true});line=[];}}
        if(line.length>1)lines.push({points:line,color:field==='zeros'?'#15803d':field==='branches'?'#7c3aed':'#ea580c',dashed:true});
      }
      for(const entry of snapshotFeatures){
        const snapshotInspector=createComplexMapInspector(entry.snapshot.spec);
        for(const y of [-.5,0,.5]){
          const line:MapValue[]=[],surface:{x:number;y:number;z:number}[]=[];
          for(let i=0;i<=64;i++){const u=entry.snapshot.spec.uMin+(entry.snapshot.spec.uMax-entry.snapshot.spec.uMin)*i/64,p=snapshotInspector.evaluate(u,y);if(p){line.push(p.value);surface.push(p.points[0]);}}
          if(line.length>1)wLines.push({points:line,color:'#64748b',dashed:true});if(surface.length>1)surfaceLines.push(surface);
        }
      }
    }
    return {zLines,wLines,surfaceLines};
  },[built,inspector,contourResult,continuation,seriesResult,series,tab,family,snapshotFeatures]);
  const errorTiles=useMemo(()=>{
    if(!built||!inspector||!seriesResult||seriesResult.error)return [];
    const tiles:{z:MapValue;size:MapValue;error:number}[]=[],n=24;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const size={re:(built.uMax-built.uMin)/n,im:(built.vMax-built.vMin)/n};
      const z={re:built.uMin+(i+.5)*size.re,im:built.vMin+(j+.5)*size.im},distance=Math.hypot(z.re-series.center.re,z.im-series.center.im);
      if(distance<=seriesResult.inner||distance>=seriesResult.outer)continue;
      const exact=inspector.evaluate(z.re,z.im)?.value,approx=seriesResult.evaluate(z);
      if(exact&&approx)tiles.push({z,size,error:Math.hypot(exact.re-approx.re,exact.im-approx.im)/(1+Math.hypot(exact.re,exact.im))});
    }
    return tiles;
  },[built,inspector,seriesResult,series]);
  const planeAction=(z:MapValue)=>{
    if(tab==='series'){setSeries(s=>({...s,center:z}));return true;}
    if((tab==='contours'||tab==='algebraic')&&authoring){setContour(s=>({...s,kind:'polygon',vertices:[...s.vertices,z]}));return true;}
    return false;
  };
  return {analysisState:analysisJob.state,analysisError:analysisJob.error,cancelSourceAnalysis:analysisJob.cancel,retrySourceAnalysis:analysisJob.retry,analysisGeneration:analysis?.generation??0,tab,setTab,contour,setContour,series,setSeries,family,setFamily,parameter,applyParameter,playing,setPlaying,snapshots,setSnapshots,snapshotFeatures,familyFeatures,equation,setEquation,authoring,setAuthoring,sessionMessage,setSessionMessage,contourResult,seriesResult,critical,discriminant,continuation,visuals,errorTiles,planeAction};
}
export type ComplexMapWorkbench=ReturnType<typeof useComplexMapWorkbench>;
