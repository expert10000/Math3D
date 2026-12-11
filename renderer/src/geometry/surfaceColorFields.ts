import {hasCompleteNativeDistanceMesh} from "./nativeDistanceCoverage";
import {refineSmoothSourceGeodesic} from "./smoothSourceGeodesic";
import {smoothPathCoveredByMesh} from "./smoothSourceCoverage";
import {prepareSurfaceDistanceBands,surfaceDistanceBands} from "./surfaceDistanceBands";
import {traceSurfaceColorContours,type SurfaceContourInput} from "./adaptiveSurfaceContours";
import {Vector3} from "three";
import {compileExpression} from "../math/expression";
import {dijkstraDistancesAndPrev,reconstructPath} from "../math/selection/geodesicGraph";
import type {GeometryObject} from "./proceduralObjects";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {geometryEvidenceFingerprint,type GeometryEvidenceField} from "./evidenceLayers";
import {DEFAULT_SURFACE_COLOR,normalizeSurfaceColor,surfaceColorKey,type SurfaceColorConfig,type SurfaceColorReference,type SurfaceColorData} from "./surfaceColorTypes";
import {displayVertexNormals,surfaceColorSampler,type UV} from "./surfaceColorSampling";
import {SurfaceColorSpatial} from "./surfaceColorSpatial";
import {intrinsicPrimitiveModel,primitiveGeodesicPaths} from "./primitiveGeodesics";
import type {IntrinsicEndpoint} from "./intrinsicGeometry";
import type {GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";

type Point=[number,number,number];
type Scalar=(point:Vector3,uv:UV|null)=>number|null;
const tuple=(p:Vector3)=>p.toArray() as Point;
const finite=(n:number|null|undefined):number|null=>typeof n==="number"&&Number.isFinite(n)?n:null;
const metric=(d:GeometryAnalyticSurfaceDefinition,uv:UV,kind:SurfaceColorConfig["distortion"]):number|null=>{
  const a=new Vector3(...d.derivativeU(...uv)).multiplyScalar(d.domain.u.max-d.domain.u.min),b=new Vector3(...d.derivativeV(...uv)).multiplyScalar(d.domain.v.max-d.domain.v.min);
  const E=a.lengthSq(),F=a.dot(b),G=b.lengthSq(),disc=Math.hypot(E-G,2*F),hi=(E+G+disc)/2;
  // det/hi avoids cancellation in the smaller eigenvalue.
  const lo=(E*G-F*F)/hi;
  if(![E,F,G,lo,hi].every(Number.isFinite)||lo<=hi*1e-14)return null;
  return kind==="u"?Math.sqrt(E):kind==="v"?Math.sqrt(G):kind==="anisotropy"?Math.sqrt(hi/lo):Math.abs(90-Math.acos(Math.max(-1,Math.min(1,F/Math.sqrt(E*G))))*180/Math.PI);
};

/** Compatibility entry point; qualified contour samples remain on the actual source. */
export const surfaceColorContours=(input:SurfaceContourInput)=>traceSurfaceColorContours(input).contours;

function graphDistance(positions:number[],indices:number[],start:Vector3,target:Vector3|null){
  const n=positions.length/3,points=Array.from({length:n},(_,i)=>new Vector3().fromArray(positions,i*3)),boxMin=new Vector3(Infinity,Infinity,Infinity),boxMax=new Vector3(-Infinity,-Infinity,-Infinity);
  points.forEach(p=>{boxMin.min(p);boxMax.max(p);});const epsilon=Math.max(Number.MIN_VALUE,Math.hypot(...boxMax.clone().sub(boxMin).toArray())*1e-9,...boxMin.toArray().map(v=>Math.abs(v)*Number.EPSILON*8),...boxMax.toArray().map(v=>Math.abs(v)*Number.EPSILON*8));
  const map=new Map<string,number>(),representatives:number[]=[],merged=points.map((p,i)=>{const key=p.toArray().map((x,j)=>Math.round((x-boxMin.getComponent(j))/epsilon)).join(":");if(!map.has(key)){map.set(key,representatives.length);representatives.push(i);}return map.get(key)!;});
  const neighbors=representatives.map(()=>new Map<number,number>());
  for(let t=0;t+2<indices.length;t+=3)for(let e=0;e<3;e++){const a=indices[t+e],b=indices[t+(e+1)%3],ma=merged[a],mb=merged[b];if(ma===mb)continue;
    const length=points[a].distanceTo(points[b]);neighbors[ma].set(mb,length);neighbors[mb].set(ma,length);}
  const nearest=(p:Vector3)=>{let best=0,distance=Infinity;points.forEach((q,i)=>{const d=q.distanceToSquared(p);if(d<distance){best=i;distance=d;}});return best;};
  const source=nearest(start),destination=target?nearest(target):null;
  const {dist,prev}=dijkstraDistancesAndPrev({seedIndex:merged[source],neighbors:neighbors.map(n=>Array.from(n.keys())),weights:neighbors.map(n=>Array.from(n.values()))});
  const path=destination!==null?reconstructPath(prev,merged[source],merged[destination]).map(i=>tuple(points[representatives[i]])):[];
  return{values:merged.map(i=>finite(dist[i])),source:tuple(points[source]),target:destination!==null?tuple(points[destination]):null,path,
    length:destination!==null?finite(dist[merged[destination]]):null};
}

export function computeGeometryColorField(input:{sourceId:string;sourceRevision:number;mesh:SurfaceMeshData;object:GeometryObject|null;colorBy?:SurfaceColorConfig;reference?:SurfaceColorReference|null;preparedDistanceBands?:ReturnType<typeof prepareSurfaceDistanceBands>["bands"]}):GeometryEvidenceField{
  const config=normalizeSurfaceColor(input.colorBy??DEFAULT_SURFACE_COLOR),mesh=input.mesh,n=mesh.positions.length/3;
  if(!Number.isInteger(n)||!n||n>150000||!Array.from(mesh.positions).every(Number.isFinite))throw new Error("Color by needs a finite surface with 1–150,000 display vertices.");
  const indices=mesh.indices?Array.from(mesh.indices):Array.from({length:n},(_,i)=>i);
  if(indices.length%3||indices.some(i=>!Number.isInteger(i)||i<0||i>=n))throw new Error("Color by needs valid triangle indices.");
  const sampler=surfaceColorSampler(input.object,input.sourceRevision),d=sampler.definition;
  const positions=Array.from(mesh.positions),points=Array.from({length:n},(_,i)=>new Vector3().fromArray(positions,i*3)),displayNormals=displayVertexNormals(mesh,indices);
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);points.forEach(p=>{min.min(p);max.max(p);});
  const tolerance=Math.max(1e-7,min.distanceTo(max)*1e-6);
  const uvs=points.map((p,i)=>{const uv=sampler.coordinates(p,i);return uv&&d&&new Vector3(...d.evaluate(...uv)).distanceTo(p)<=tolerance*8?uv:null;});
  const normals=points.map((p,i)=>{const source=sampler.normal(p,uvs[i]);
    // Caps duplicate rim positions with a different smooth normal than the sidewall.
    return input.object?.type==="cylinder"&&source&&displayNormals[i].dot(source)<.5?displayNormals[i]:source??displayNormals[i];});
  const capCenters=d&&input.object?.type==="cylinder"?[d.domain.v.min,d.domain.v.max].map(v=>new Vector3(...d.evaluate(0,v)).add(new Vector3(...d.evaluate(Math.PI,v))).multiplyScalar(.5)):null;
  const cylinderAxis=capCenters?capCenters[1].clone().sub(capCenters[0]).normalize():null;
  const matchesChart=!!d&&uvs.some(Boolean)&&uvs.every((uv,i)=>!!uv||!!capCenters&&!!cylinderAxis&&Math.abs(displayNormals[i].dot(cylinderAxis))>.99&&capCenters.some(center=>Math.abs(points[i].clone().sub(center).dot(cylinderAxis))<=tolerance));
  const color:SurfaceColorData={version:1,key:surfaceColorKey(config),config,label:"",unit:"",method:"",notes:[],values:[],rgb:null,contours:[],path:[],pathLength:null,chordLength:null,markers:[],reference:null};
  let distanceContourMesh:ReturnType<typeof surfaceDistanceBands>["contourMesh"]=null;
  let scalar:Scalar=()=>null,contourDefinition=matchesChart?d:null;
  if(config.mode==="normal"||config.mode==="height"){
    const axis=new Vector3(...config.axis),valid=axis.toArray().every(Number.isFinite)&&axis.length()>1e-12;axis.normalize();
    if(config.mode==="normal"){
      color.label=config.normalMode==="rgb"?"Normal direction RGB":`Normal angle to (${axis.toArray().map(v=>v.toPrecision(3)).join(", ")})`;color.unit=config.normalMode==="rgb"?"RGB = (n + 1) / 2":"degrees";
      color.method="oriented-source-or-display-normal";color.notes.push("Normals follow the source orientation or display triangle winding. RGB maps world X, Y, Z to red, green, blue; it has no scalar range.");
      if(config.normalMode==="rgb")color.rgb=normals.flatMap(v=>v.toArray().map(x=>(x+1)/2));
      scalar=(p,uv)=>{const normal=sampler.normal(p,uv);return normal&&valid?Math.acos(Math.max(-1,Math.min(1,normal.dot(axis))))*180/Math.PI:null;};
      color.values=normals.map(v=>v.lengthSq()>.5?(config.normalMode==="rgb"?0:valid?Math.acos(Math.max(-1,Math.min(1,v.dot(axis))))*180/Math.PI:null):null);
    }else{color.label=`Height along axis (${axis.toArray().map(v=>v.toPrecision(3)).join(", ")})`;color.unit="scene-unit";color.method="world-position-projection";scalar=p=>valid?p.dot(axis):null;}
    if(!valid&&(config.mode==="height"||config.normalMode==="angle"))color.notes.push("Choose a finite, nonzero axis direction.");
  }else if(config.mode==="custom"){
    color.label=`f(${config.variables==="xyz"?"x,y,z":"u,v"}) = ${config.formula.length>80?config.formula.slice(0,77)+"…":config.formula}`;color.unit="field value";color.method=matchesChart?"source-evaluated-scalar":"display-mesh-scalar";
    if(config.formula.length>2048)throw new Error("Use a formula of at most 2,048 characters.");
    const compiled=compileExpression(config.formula,config.variables==="xyz"?["x","y","z"]:["u","v"]);
    if(!compiled.fn)throw new Error(compiled.error?.message??"Enter a scalar formula.");
    scalar=(p,uv)=>config.variables==="uv"?uv?finite(compiled.fn!({u:uv[0],v:uv[1]})):null:finite(compiled.fn!({x:p.x,y:p.y,z:p.z}));
    color.notes.push(config.variables==="xyz"?"Coordinates are world scene coordinates. Blue is negative, red positive, pale is zero in a symmetric range.":"u,v use the source chart's actual parameter domains; unsupported surface regions are undefined.");
    if(config.variables==="uv"&&!d)color.notes.push("This surface has no supported parameter chart. Choose f(x,y,z).");
  }else if(config.mode==="distortion"){
    color.label=({u:"u directional stretch",v:"v directional stretch",anisotropy:"Parameter anisotropy",obliqueness:"Grid obliqueness"})[config.distortion];
    color.unit=config.distortion==="obliqueness"?"degrees from orthogonal":config.distortion==="anisotropy"?"ratio":"scene-unit / normalized parameter";
    color.method=d?.capabilities.first==="exact"?"source-first-fundamental-form":"sampled-source-first-fundamental-form";
    scalar=(_p,uv)=>d&&uv?metric(d,uv,config.distortion):null;
    color.notes.push("Both parameter domains are normalized to [0,1] before comparing stretch. Anisotropy is the ratio of singular values; obliqueness is |90° − angle(u,v)|. Singular charts, including sphere poles, are undefined.");
    if(!d)color.notes.push("Requires a supported parameterized source; imported triangle surfaces have no source u,v grid.");
  }else if(config.mode==="distance"){
    color.label="Surface distance";color.unit="scene-unit";
    const primitive=d&&config.distanceSolver==="automatic"?intrinsicPrimitiveModel(d):null;
    const completePrimitive=primitive&&matchesChart&&(!config.sourcePoint||hasCompleteNativeDistanceMesh(input.object,mesh));
    const model=completePrimitive?primitive:null;
    if(primitive&&config.sourcePoint&&!completePrimitive){
      color.notes.push("Analytic distance requires the complete native tessellation. Display triangles define this surface's traversable region.");
    }
    const endpoint=(point:Point):IntrinsicEndpoint|null=>{const uv=sampler.coordinates(new Vector3(...point));
      // A cylinder cap is outside the analytic sidewall problem, including its ambiguous rim.
      if(model?.kind==="cylinder"&&uv&&d&&(Math.abs(uv[1]-d.domain.v.min)<1e-7||Math.abs(uv[1]-d.domain.v.max)<1e-7))return null;
      return uv&&d?{u:uv[0],v:uv[1],semantic:"picked-surface-point",surfacePoint:d.evaluate(...uv)}:null;};
    const start=config.sourcePoint?endpoint(config.sourcePoint):null,destination=config.targetPoint?endpoint(config.targetPoint):null;
    if(model&&d&&start&&(!config.targetPoint||destination)){
      color.method=`analytic-${model.kind}-surface-distance`;
      const sphereVector=(uv:UV)=>new Vector3(Math.sin(uv[1])*Math.cos(uv[0]),Math.sin(uv[1])*Math.sin(uv[0]),Math.cos(uv[1]));
      const a=sphereVector([start.u,start.v]);
      scalar=(p,uv)=>{if(!uv)return null;if(model.kind==="plane")return p.distanceTo(new Vector3(...start.surfacePoint));
        if(model.kind==="cylinder"){const delta=((uv[0]-start.u+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;return Math.hypot(model.radius*delta,model.axialScale*(uv[1]-start.v));}
        const b=sphereVector(uv);return model.radius*Math.atan2(a.clone().cross(b).length(),Math.max(-1,Math.min(1,a.dot(b))));};
      color.markers.push({point:[...start.surfacePoint],label:"Source"});
      if(destination){const path=primitiveGeodesicPaths(d,model,start,destination,129)[0];color.path=path.points.map(p=>[...p]);color.pathLength=path.length;color.chordLength=new Vector3(...start.surfacePoint).distanceTo(new Vector3(...destination.surfacePoint));
        color.markers.push({point:[...destination.surfacePoint],label:"Destination"});if(path.nonUnique)color.notes.push("Several shortest paths have the same length; one representative is shown.");}
      color.notes.push("Analytic shortest distance on the native primitive. The clicked display point is projected to its source chart. Cylinder distance applies to its sidewall; caps are undefined.");
    }else if(config.sourcePoint){
      let graph:ReturnType<typeof graphDistance>|undefined,interior=false;
      if(config.distanceSolver!=="edge-graph"){
        try{const improved=input.preparedDistanceBands
            ?{...input.preparedDistanceBands,target:null,path:[],length:null}
            :surfaceDistanceBands(mesh,config.sourcePoint,config.targetPoint,config.distanceDetail,config.contours);
          graph=improved;interior=true;distanceContourMesh=improved.contourMesh;
          if(improved.reduced)color.notes.push("High distance detail exceeded the surface workload limit; Balanced sampling is used.");
          else if(improved.crossingsLimited)color.notes.push("The crossing budget was reached. High detail prioritizes longer edges.");
        }catch(error){color.notes.push(`${error instanceof Error?error.message:String(error)} Distance bands use the edge-graph fallback.`);}
      }
      graph ??= graphDistance(positions,indices,new Vector3(...config.sourcePoint),config.targetPoint?new Vector3(...config.targetPoint):null);
      color.method=interior?"triangle-interior-graph-approximation":"welded-display-edge-graph-approximation";color.values=graph.values;color.path=graph.path;color.pathLength=graph.length;
      color.chordLength=graph.target?new Vector3(...graph.source).distanceTo(new Vector3(...graph.target)):null;
      color.markers.push({point:graph.source,label:interior?"Source (surface point)":"Source (vertex snapped)"});if(graph.target)color.markers.push({point:graph.target,label:interior?"Destination (surface point)":"Destination (vertex snapped)"});
      color.notes.push(interior?"Sampled triangle-interior distance bands start at the picked surface point. Routes cross face interiors through shared edge samples. High detail adds samples and chooses crossings between them. This is a surface-graph approximation, not an exact continuous distance field. Boundaries and disconnected regions are respected.":"Edge-graph approximation, not an exact continuous geodesic. Distance-band samples and the preview path snap to display vertices and follow triangle edges; results depend on tessellation and leave disconnected components undefined.");
      if(config.distanceSolver==="automatic"&&d&&!primitive&&matchesChart&&config.targetPoint){
        try{
          if(!interior)throw new Error("Smooth refinement requires qualified display topology.");
          const sourceUV=sampler.coordinates(new Vector3(...config.sourcePoint)),targetUV=sampler.coordinates(new Vector3(...config.targetPoint));
          if(!sourceUV||!targetUV)throw new Error("This source does not provide inverse parameters for picked points.");
          if(input.object?.type==="cylinder"&&[sourceUV,targetUV].some(uv=>Math.abs(uv[1]-d.domain.v.min)<1e-8||Math.abs(uv[1]-d.domain.v.max)<1e-8))throw new Error("Smooth cylinder refinement applies to sidewall points away from ambiguous cap rims.");
          const seed=graph.path.map(p=>sampler.coordinates(new Vector3(...p)));
          const refined=refineSmoothSourceGeodesic(d,sourceUV,targetUV,config.distanceDetail,seed.every(Boolean)?seed as UV[]:undefined);
          if(!smoothPathCoveredByMesh(refined.parameters,d,uvs,indices))throw new Error("The smooth candidate cannot be qualified inside the represented source region; holes, boundaries or singular chart faces use the triangle solver.");
          color.path=refined.points;color.pathLength=refined.length;color.chordLength=Math.hypot(...refined.points[0].map((v,i)=>v-refined.points.at(-1)![i]));
          color.markers=[{point:refined.points[0],label:"Source (smooth source projection)"},{point:refined.points.at(-1)!,label:"Destination (smooth source projection)"}];
          color.smoothPath={status:"ready",refinementChange:refined.refinementChange,residual:refined.residual,
            message:`Smooth-source refined path: a local numerical candidate, not a certified global shortest path. Picks are projected to the source chart; curve samples lie on the smooth source. ${input.object?.type==="cylinder"?"This smooth chart covers the sidewall only; caps are excluded. ":""}Estimated length change on refinement: ${refined.refinementChange.toPrecision(3)} scene-unit. Distance bands still approximate the display triangles.`};
        }catch(error){color.smoothPath={status:"unavailable",message:`${error instanceof Error?error.message:String(error)} A display-surface path is used instead.`,refinementChange:null,residual:null};}
      }
      contourDefinition=null;
    }else{color.method=model?`analytic-${model.kind}-surface-distance`:"edge-graph-approximation";color.notes.push("Click the surface to set a source. Click a second point for the shortest path; the next click starts a new pair.");}
  }else if(config.mode==="deviation"){
    color.label="Signed reference deviation";color.unit="scene-unit";
    const reference=input.reference;
    if(reference&&reference.sourceId!==input.sourceId){
      color.reference={sourceId:reference.sourceId,sourceRevision:reference.sourceRevision,fingerprint:geometryEvidenceFingerprint(reference.mesh)};
      const ref=surfaceColorSampler(reference.object,reference.sourceRevision),model=ref.definition?intrinsicPrimitiveModel(ref.definition):null;
      if(model?.kind==="sphere"&&ref.definition){const center=new Vector3(...ref.definition.evaluate(0,0)).add(new Vector3(...ref.definition.evaluate(0,Math.PI))).multiplyScalar(.5);
        scalar=p=>p.distanceTo(center)-model.radius;color.method="analytic-oriented-sphere-reference";color.notes.push("Positive = outside the reference sphere; negative = inside. Distance is to the exact oriented sphere.");
      }else if(model?.kind==="plane"&&ref.definition){const definition=ref.definition,u=(definition.domain.u.min+definition.domain.u.max)/2,v=(definition.domain.v.min+definition.domain.v.max)/2,origin=new Vector3(...definition.evaluate(u,v)),normal=ref.normal(origin,[u,v])!;
        scalar=p=>{const uv=ref.coordinates(p);if(!uv||uv[0]<definition.domain.u.min||uv[0]>definition.domain.u.max||uv[1]<definition.domain.v.min||uv[1]>definition.domain.v.max)return null;return p.clone().sub(origin).dot(normal);};
        color.method="analytic-oriented-plane-reference";color.notes.push("Positive = reference normal side; negative = opposite side. An open plane has no global inside/outside. Samples outside the finite reference rectangle are undefined.");
      }else{const spatial=new SurfaceColorSpatial(reference.mesh);scalar=p=>spatial.deviation(p);color.method="oriented-closed-mesh-reference";color.notes.push(spatial.reason,"Distance is to the reference's triangles; positive outside, negative inside only where closed-boundary and local material orientation checks agree. Self-intersecting or ambiguous samples are undefined.");}
    }else{color.method="reference-unavailable";color.notes.push("Select a different oriented reference surface. Open or inconsistently oriented triangle references cannot supply an inside/outside sign.");}
  }else if(config.mode==="thickness"){
    color.label="Inward-normal thickness";color.unit="scene-unit";color.method="oriented-opposite-wall-ray";
    const spatial=new SurfaceColorSpatial(mesh);color.notes.push(spatial.reason,"Distance follows the inward display normal to the first opposing boundary. Both walls must separate material from empty space with consistent orientation. It is not minimum Euclidean wall thickness; ambiguous or missing opposite walls are undefined.");
    color.values=points.map((p,i)=>normals[i].lengthSq()>.5?spatial.thickness(p,normals[i]):null);contourDefinition=null;
  }
  if(!color.values.length)color.values=points.map((p,i)=>finite(scalar(p,uvs[i])));
  color.values=color.values.map(finite);
  if(config.mode==="deviation"){let largest=-1,index=-1;color.values.forEach((v,i)=>{if(v!==null&&Math.abs(v)>largest){largest=Math.abs(v);index=i;}});
    if(index>=0)color.markers.push({point:tuple(points[index]),label:`Largest sampled |deviation| = ${largest.toPrecision(6)}`});}
  const valid=color.values.filter((v):v is number=>v!==null);
  if(config.contours&&(valid.length||contourDefinition)&&!(config.mode==="normal"&&config.normalMode==="rgb")){
    const lo=distanceContourMesh?0:valid.reduce((a,b)=>Math.min(a,b),Infinity),hi=valid.reduce((a,b)=>Math.max(a,b),-Infinity);
    const levels=hi>lo?Array.from({length:7},(_,i)=>lo*(1-(i+1)/8)+hi*((i+1)/8)):[];
    if((["custom","height","deviation"].includes(config.mode)||lo<=0&&hi>=0)&&!levels.includes(0))levels.unshift(0);
    const meshScalar=config.mode==="height"||config.mode==="deviation"||config.mode==="custom"&&config.variables==="xyz";
    const traced=traceSurfaceColorContours({definition:contourDefinition,scalar,positions,indices,values:color.values,...distanceContourMesh,levels,detail:config.contourDetail,meshScalar,joinTriangleSegments:!!distanceContourMesh});
    color.contours=traced.contours;color.contourSampling=traced.sampling;
    if(traced.sampling.budgetLimited||traced.sampling.segmentLimitReached)color.notes.push("Contour workload limit reached: only part of the contours is shown. Simplify the field or use a smaller source region.");
    else if(traced.sampling.depthLimitReached)color.notes.push("Some contour regions need more detail. Try High detail; very small or tangential features may still be missed.");
    if(color.contours.some(c=>c.level===0)&&!(lo<=0&&hi>=0))color.notes.push("The source has a zero contour between display vertices. Refine tessellation to show the interior scalar colours.");
    if(d&&!matchesChart)color.notes.push("Display vertices do not fully match the source chart. Contours use the display triangle field.");
    if(contourDefinition&&uvs.some(uv=>!uv)){
      const remaining:number[]=[];for(let i=0;i+2<indices.length;i+=3)if(indices.slice(i,i+3).some(id=>!uvs[id]))remaining.push(...indices.slice(i,i+3));
      if(remaining.length){const extra=traceSurfaceColorContours({definition:null,scalar,positions,indices:remaining,values:color.values,levels,detail:config.contourDetail,meshScalar,
        limits:{evaluations:(config.contourDetail==="fine"?360000:120000)-traced.sampling.evaluations,segments:25000-color.contours.length}});
        color.contours.push(...extra.contours);
        for(const flag of ["budgetLimited","segmentLimitReached","depthLimitReached"] as const)traced.sampling[flag] ||= extra.sampling[flag];
        traced.sampling.evaluations+=extra.sampling.evaluations;traced.sampling.cells+=extra.sampling.cells;traced.sampling.maxDepth=Math.max(traced.sampling.maxDepth,extra.sampling.maxDepth);
        color.notes.push(meshScalar?"Regions outside the source chart, such as cylinder caps, reevaluate the scalar on the actual triangles.":"Regions outside the source chart, such as cylinder caps, use triangle-interpolated field contours.");}

    }
    color.notes.push(distanceContourMesh?"Distance contours use the sampled face interiors and the picked source. Surface colors and probes still use display vertices.":contourDefinition?"Contour vertices are refined on the actual source surface; polylines approximate the intervening curves. Zero is drawn in white. Sampling adapts near level curves and nonlinear regions; it does not certify that every feature has been found.":meshScalar?"Contours reevaluate the scalar inside the actual display triangles. The mesh shape still depends on tessellation; zero is drawn in white.":"Contours interpolate the triangle field; zero is drawn in white.");
  }
  const quality=color.values.map(v=>v===null?"unsupported" as const:"valid" as const),coverage={valid:valid.length,unsupported:n-valid.length,uncertain:0,boundary:0,sharp:0};
  return{sourceId:input.sourceId,sourceRevision:input.sourceRevision,fingerprint:geometryEvidenceFingerprint(mesh),method:color.method,basis:input.object?`${input.object.name} · world surface`:"Display triangle surface",
    positions,indices,K:Array(n).fill(null),H:Array(n).fill(null),k1:Array(n).fill(null),k2:Array(n).fill(null),normals:normals.flatMap(tuple),d1:Array(n*3).fill(0),d2:Array(n*3).fill(0),directionValid:Array(n).fill(0),warnings:Array(n).fill(0),quality,coverage,notes:color.notes,coloring:color};
}
