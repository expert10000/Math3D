import {Color,Vector3} from "three";
import type {GeometryEvidenceField,EvidenceLayerSettings,EvidenceQuantity} from "./evidenceLayers";
import {EVIDENCE_QUALITY_COLORS} from "./evidenceLayers";
import type {OverlayMeshGroup,OverlayPolylineGroup} from "../components/SurfaceViewer";
import {DISTANCE_ROUTE_A_COLOR,DISTANCE_ROUTE_B_COLOR,isPinnedDistanceTarget,type PinnedDistanceRoute} from "./distanceSourceSession";
export const EVIDENCE_GRADIENT="linear-gradient(90deg,#2767a2,#39b6c4,#eef4ce,#f3a43a,#b52e35)";
export const evidenceValues=(field:GeometryEvidenceField,quantity:EvidenceQuantity)=>(quantity==="color"?field.coloring?.values:quantity==="quality"?[]:field[quantity])??[];
type EvidenceRangeSettings=Pick<EvidenceLayerSettings,"quantity"|"rangeMode"|"min"|"max">;
type EvidenceRenderingSettings=EvidenceRangeSettings&Pick<EvidenceLayerSettings,"directions">;
export function evidenceRange(field:GeometryEvidenceField,settings:EvidenceRangeSettings){
  const values=settings.quantity==="quality"?[]:evidenceValues(field,settings.quantity).filter((v):v is number=>v!==null&&Number.isFinite(v));
  let min=values.length?values.reduce((a,b)=>Math.min(a,b),Infinity):0,max=values.length?values.reduce((a,b)=>Math.max(a,b),-Infinity):1;
  if(settings.quantity==="color"&&field.coloring?.method==="triangle-interior-graph-approximation"&&values.length)min=0;
  if(settings.rangeMode==="symmetric"){max=Math.max(Math.abs(min),Math.abs(max))||1;min=-max;}
  if(settings.rangeMode==="manual"){min=settings.min;max=settings.max;}
  if(!Number.isFinite(min)||!Number.isFinite(max)||min>=max){const center=Number.isFinite(min)?min:0;
    const padding=center===0?1e-9:Math.max(Math.abs(center)*Number.EPSILON*8,Number.MIN_VALUE*8);
    const lower=center-padding,upper=center+padding;min=Number.isFinite(lower)?lower:center;max=Number.isFinite(upper)?upper:center;}
  return{min,max};
}
const ramp=["#2767a2","#39b6c4","#eef4ce","#f3a43a","#b52e35"].map(hex=>new Color(hex));
export function renderGeometryEvidence(field:GeometryEvidenceField,settings:EvidenceRenderingSettings,pinnedRoute:PinnedDistanceRoute|null=null):{mesh:OverlayMeshGroup;lines:OverlayPolylineGroup[];glyphs:OverlayMeshGroup[];range:{min:number;max:number}}{
  const range=evidenceRange(field,settings),colors:number[]=[],positions:number[]=[],n=field.quality.length;
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i<n;i++){const p=new Vector3().fromArray(field.positions,i*3);min.min(p);max.max(p);}
  const offset=Math.max(1e-6,max.distanceTo(min)*.00008),length=max.distanceTo(min)*.025;
  const glyphPositions:[number[],number[]]=[[],[]],glyphIndices:[number[],number[]]=[[],[]];
  const stride=Math.max(1,Math.ceil(n/70));
  for(let i=0;i<n;i++){
    const scalar=settings.quantity==="quality"?null:evidenceValues(field,settings.quantity)[i]??null;
    let color=new Color(EVIDENCE_QUALITY_COLORS[field.quality[i]]);
    if(settings.quantity==="color"&&field.coloring?.rgb&&scalar!==null){color.setRGB(...field.coloring.rgb.slice(i*3,i*3+3) as [number,number,number]);}
    else if(settings.quantity!=="quality"&&scalar!==null&&Number.isFinite(scalar)){const scale=Math.max(Math.abs(range.min),Math.abs(range.max));
      const fraction=(scalar/scale-range.min/scale)/(range.max/scale-range.min/scale);
      const t=Math.max(0,Math.min(1,fraction))*4;const lo=Math.min(3,Math.floor(t));color=ramp[lo].clone().lerp(ramp[lo+1],t-lo);}
    colors.push(color.r,color.g,color.b);
    const p=new Vector3().fromArray(field.positions,i*3).addScaledVector(new Vector3().fromArray(field.normals,i*3),offset);positions.push(p.x,p.y,p.z);
    if(settings.directions&&field.directionValid[i]&&i%stride===0)for(const fieldName of ["d1","d2"] as const){
      const direction=new Vector3().fromArray(field[fieldName],i*3).normalize().multiplyScalar(length*.5);const a=p.clone().sub(direction),b=p.clone().add(direction);
      const axis=fieldName==="d1"?0:1,normal=new Vector3().fromArray(field.normals,i*3),side=normal.clone().cross(direction).normalize().multiplyScalar(length*.015);
      const base=glyphPositions[axis].length/3;
      for(const point of [a.clone().sub(side),a.clone().add(side),b.clone().add(side),b.clone().sub(side)])glyphPositions[axis].push(...point.addScaledVector(normal,offset*4).toArray());
      glyphIndices[axis].push(base,base+1,base+2,base,base+2,base+3);}
  }
  const coloring=settings.quantity==="color"?field.coloring:null;
  const lines:OverlayPolylineGroup[]=coloring?[{zero:false,color:0x17243b,width:1.4},{zero:true,color:0x17243b,width:5},{zero:true,color:0xffffff,width:3}].map(style=>({lines:coloring.contours.filter(c=>(c.level===0)===style.zero).map(c=>c.points.map(([x,y,z])=>({x,y,z}))),color:style.color,opacity:1,widthPixels:style.width})):[];
  const sameDestination=pinnedRoute&&coloring&&isPinnedDistanceTarget(pinnedRoute,coloring.config.targetPoint);
  if(pinnedRoute)lines.push({lines:[pinnedRoute.path.map(([x,y,z])=>({x,y,z}))],color:DISTANCE_ROUTE_A_COLOR,widthPixels:7,opacity:1});
  if(coloring?.path.length&&!sameDestination)lines.push({lines:[coloring.path.map(([x,y,z])=>({x,y,z}))],color:DISTANCE_ROUTE_B_COLOR,widthPixels:4,opacity:1});
  const markerPoints=(sameDestination ? coloring!.markers.slice(0,1) : coloring?.markers??[]).map(({point},index)=>({
    point,color:index===0&&coloring?.config.mode==="distance"?0x20ff90:DISTANCE_ROUTE_B_COLOR,
  }));
  if(pinnedRoute)markerPoints.push({point:pinnedRoute.path.at(-1)!,color:DISTANCE_ROUTE_A_COLOR});
  const markers:OverlayMeshGroup[]=markerPoints.map(({point,color})=>{
    const p=new Vector3(...point),r=Math.max(length*.22,1e-6),vertices:number[]=[];
    for(const v of [[r,0,0],[-r,0,0],[0,r,0],[0,-r,0],[0,0,r],[0,0,-r]])vertices.push(...p.clone().add(new Vector3(...v)).toArray());
    return{positions:vertices,indices:[0,2,4,2,1,4,1,3,4,3,0,4,2,0,5,1,2,5,3,1,5,0,3,5],color,doubleSided:true,depthTest:false,renderOrder:260};
  });
  return{mesh:{positions,indices:field.indices,colors,color:0xffffff,doubleSided:true,depthTest:true,depthWrite:true,opacity:1,renderOrder:240},
    lines,glyphs:[...markers,...glyphPositions.map((positions,axis)=>({positions,indices:glyphIndices[axis],color:axis===0?0xffffff:0x10243b,doubleSided:true,depthTest:true,depthWrite:false,opacity:.999,renderOrder:250}))],range};
}
export const evidenceQuantityForOutput=(id:string):EvidenceQuantity|null=>({K:"K",H:"H",k1:"k1",k2:"k2"} as Record<string,EvidenceQuantity>)[id]??null;
