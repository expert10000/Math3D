import type {MathematicalFieldGrid} from "./mathematicalFieldAnalysis";

export type FieldPreviewPoint=readonly [number,number];
export type FieldPreviewSegment=readonly [FieldPreviewPoint,FieldPreviewPoint];
/** Preview geometry is in normalized grid coordinates, not physical coordinates. No interpolation across masked cells. */
export function buildMathematicalFieldSlicePreview(grid:MathematicalFieldGrid,level=0){
  const axes=grid.shape.map((n,i)=>n>1?i:-1).filter(i=>i>=0);
  if(axes.length!==2||!Number.isFinite(level)||grid.points.length!==grid.shape.reduce((a,b)=>a*b,1))return null;
  const [a,b]=axes as [number,number],nx=grid.shape[a]!,ny=grid.shape[b]!;
  if(grid.points.length!==nx*ny)return null;
  const position=(i:number):FieldPreviewPoint=>[Math.floor(i/ny)/(nx-1),(i%ny)/(ny-1)];
  const cells=grid.points.map((_,i)=>{
    const sample=grid.samples[i],mask=grid.mask[i]??"not-evaluated";
    const v=sample&&sample.coordinateUnitsCompatible&&sample.componentUnitsCompatible?
      (grid.kind==="scalar"?sample.gradient:sample.value):null;
    const projected:FieldPreviewPoint|null=v?[v[a]!,v[b]!]:null;
    return {index:i,position:position(i),mask,projected,scalar:grid.kind==="scalar"?sample?.value?.[0]??null:null};
  });
  const max=Math.max(0,...cells.map(c=>c.projected?Math.hypot(...c.projected):0));
  const glyphs=cells.flatMap(c=>c.projected&&max>0&&Number.isFinite(max)?[{index:c.index,origin:c.position,
    // Apply one linear scale to projected components; scale is for this preview only.
    delta:[c.projected[0]/max*.38/(nx-1),c.projected[1]/max*.38/(ny-1)] as FieldPreviewPoint}]:[]);
  const contours:FieldPreviewSegment[]=[];
  if(grid.kind==="scalar"){
    const triangle=(ids:number[])=>{
      const vertices=ids.map(i=>cells[i]!);
      const points:FieldPreviewPoint[]=[];
      const add=(p:FieldPreviewPoint)=>{if(!points.some(q=>q[0]===p[0]&&q[1]===p[1]))points.push(p);};
      for(let k=0;k<3;k++){
        const u=vertices[k]!,v=vertices[(k+1)%3]!,f=u.scalar!-level,g=v.scalar!-level;
        if(!Number.isFinite(f)||!Number.isFinite(g))return;
        if(f===0)add(u.position);
        if(f<0&&g>0||f>0&&g<0){const m=Math.max(Math.abs(f),Math.abs(g)),t=(Math.abs(f)/m)/(Math.abs(f)/m+Math.abs(g)/m);
          add([u.position[0]+t*(v.position[0]-u.position[0]),u.position[1]+t*(v.position[1]-u.position[1])]);}
      }
      if(points.length===2)contours.push([points[0]!,points[1]!]); // omit all-zero plateaus
    };
    for(let i=0;i<nx-1;i++)for(let j=0;j<ny-1;j++){
      const p=i*ny+j,q=p+ny,r=p+1,s=q+1;
      if([p,q,r,s].some(k=>cells[k]!.mask!=="valid"||cells[k]!.scalar===null))continue;
      triangle([p,q,s]);triangle([p,s,r]);
    }
  }
  return {axes:[a,b] as const,shape:[nx,ny] as const,cells,glyphs,contours};
}
