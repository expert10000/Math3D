import {Matrix3,Vector3} from "three";
import type {GeometryObject} from "./proceduralObjects";
import {geometryObjectWorldMatrix} from "./constructionAnalysisSource";

/** A box has six smooth planar regions, not one globally smooth surface chart. */
export function geometryBoxPlanarSource(object:GeometryObject|null){
  if(object?.type!=="box")return null;
  const half=["width","height","depth"].map(key=>Number(object.params[key]??1)/2);
  const matrix=geometryObjectWorldMatrix(object);
  if(!half.every(value=>Number.isFinite(value)&&value>0)||Math.abs(matrix.determinant())<1e-12)return null;
  const inverse=matrix.clone().invert(),normalMatrix=new Matrix3().getNormalMatrix(matrix),tolerance=Math.max(...half)*1e-6;
  return(world:Vector3)=>{
    const local=world.clone().applyMatrix4(inverse).toArray();
    if(local.some((value,axis)=>Math.abs(value)>half[axis]+tolerance))return null;
    const axes=local.map((value,axis)=>Math.abs(Math.abs(value)-half[axis])<=tolerance);
    const count=axes.filter(Boolean).length;if(!count)return null;
    const normal=new Vector3(...local.map((value,axis)=>axes[axis]?Math.sign(value):0) as [number,number,number]).applyNormalMatrix(normalMatrix);
    return{interior:count===1,normal:normal.toArray()};
  };
}
