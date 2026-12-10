import { useRef } from 'react';
import type { ComplexMapSweepBuild, ComplexMapSweepSpec } from '../math/complexMapSweep';
import { useComplexMapTask } from './useComplexMapTask';

export function useComplexMapPhaseColors(spec:ComplexMapSweepSpec|null,mesh:ComplexMapSweepBuild|null,active:boolean,bands:boolean,showError:boolean,tolerance:number) {
  const identity=useRef({mesh,generation:0});
  if(identity.current.mesh!==mesh)identity.current={mesh,generation:identity.current.generation+1};
  // Key the arrays by their immutable build identity, never by serializing their contents.
  const key=JSON.stringify([identity.current.generation,spec,bands,showError,tolerance]);
  return useComplexMapTask(active&&spec&&mesh?{kind:'colors',spec,uvs:mesh.uvs,vertexSheets:mesh.vertexSheets,errors:showError?mesh.errors:undefined,bands,tolerance}:null,key);
}
