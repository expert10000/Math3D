import process from "node:process";
import {prepareSurfaceDistanceBands,surfaceDistanceBands} from "./surfaceDistanceBands";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {GeometryEvidenceLayersPanel} from "../components/GeometryEvidenceLayersPanel";
import {describe,it,expect} from "vitest";
import {BoxGeometry,Vector3} from "three";
import {createGeometryObject,GEOMETRY_OBJECT_REGISTRY,type GeometryObject} from "./proceduralObjects";
import {geometryObjectWorldMatrix} from "./constructionAnalysisSource";
import {geometryReportObjectSurface} from "./reportSurfaceSource";
import {computeGeometryEvidenceField,DEFAULT_EVIDENCE_LAYER} from "./evidenceLayers";
import {computeGeometryColorField} from "./surfaceColorFields";
import {estimateDeviationToleranceAreas} from "./deviationTolerance";
import {DEFAULT_SURFACE_COLOR,type SurfaceColorConfig} from "./surfaceColorTypes";
import {SurfaceColorSpatial} from "./surfaceColorSpatial";
import {renderGeometryEvidence} from "./evidenceLayerRendering";
import {completeContinuousSurfacePath} from "./continuousSurfacePath";
import {DISTANCE_ROUTE_A_COLOR,DISTANCE_ROUTE_B_COLOR,distanceRouteMeasurements,pinDistanceRoute} from "./distanceSourceSession";
import {restoreGeometryStudy,serializeGeometryStudy,DEFAULT_GEOMETRY_STUDY_SETTINGS} from "./geometryStudy";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
import {DEFAULT_REPORT_OPTIONS} from "./reportComputation";
import {evaluateExactSurfacePoint} from "./exactSurfaceAnalysis";

const meshFor=(object:GeometryObject)=>{const g=GEOMETRY_OBJECT_REGISTRY[object.type].build(object.params);g.applyMatrix4(geometryObjectWorldMatrix(object));
  const mesh={positions:Float32Array.from(g.getAttribute("position").array),indices:g.index?Uint32Array.from(g.index.array):null,normals:Float32Array.from(g.getAttribute("normal").array)};g.dispose();return mesh;};
const compute=(object:GeometryObject,config:Partial<SurfaceColorConfig>={})=>computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh:meshFor(object),colorBy:{...DEFAULT_SURFACE_COLOR,...config}});
const finiteValues=(values:(number|null)[])=>values.filter((v):v is number=>v!==null);
const sphere=()=>createGeometryObject("sphere","sphere");
describe("Geometry surface Color by",()=>{
  it("orders signed principal curvatures on a transformed elliptical cylinder",()=>{
    const object=createGeometryObject("cylinder","ellipse");object.params.heightSegments=8;object.params.radialSegments=64;
    object.transform.scale={x:2,y:3,z:1};object.transform.rotation={x:10,y:35,z:80};
    const field=computeGeometryEvidenceField({sourceId:object.id,sourceRevision:0,object,mesh:meshFor(object),basis:"object"});
    const values=finiteValues(field.k1);expect(values.length).toBeGreaterThan(100);
    expect(Math.min(...values)).toBeCloseTo(.25,4);expect(Math.max(...values)).toBeCloseTo(2,4);
    expect(finiteValues(field.k2).every(v=>Math.abs(v)<1e-7)).toBe(true);
    const d=geometryReportObjectSurface(object)!;const a=evaluateExactSurfacePoint({definition:d,u:.4,v:0}),b=evaluateExactSurfacePoint({definition:{...d,orientation:{...d.orientation,sign:d.orientation.sign===1?-1:1}},u:.4,v:0});
    expect(b.principalCurvatures.k1).toBeCloseTo(-a.principalCurvatures.k2!,8);expect(b.principalCurvatures.k2).toBeCloseTo(-a.principalCurvatures.k1!,8);
  });
  it("colors a sphere by z−0.5 with its actual sphere/plane zero intersection",()=>{
    const field=compute(sphere()),color=field.coloring!;
    expect(color.values.every(v=>v!==null)).toBe(true);expect(Math.min(...finiteValues(color.values))).toBeCloseTo(-1.5);expect(Math.max(...finiteValues(color.values))).toBeCloseTo(.5);
    const zero=color.contours.filter(c=>c.level===0);expect(zero.length).toBeGreaterThan(60);
    const perimeter=zero.reduce((sum,line)=>sum+new Vector3(...line.points[0]).distanceTo(new Vector3(...line.points[1])),0);expect(perimeter).toBeCloseTo(2*Math.PI*Math.sqrt(3)/2,2);
    for(const line of zero)for(const p of line.points){expect(p[2]).toBeCloseTo(.5,8);expect(Math.hypot(...p)).toBeCloseTo(1,10);expect(Math.hypot(p[0],p[1])).toBeCloseTo(Math.sqrt(3)/2,8);}
    const rendering=renderGeometryEvidence(field,{...DEFAULT_EVIDENCE_LAYER,quantity:"color"});
    expect(rendering.lines.find(l=>l.color===0xffffff)?.lines.length).toBe(zero.length);
  });
  it("finds source zero curves when every coarse display vertex is positive",()=>{
    const plane=createGeometryObject("plane","coarse");const field=compute(plane,{formula:"(x-0.123)^2+(y-0.234)^2-0.0036"});
    expect(field.coloring!.values.every(v=>v!==null&&v>0)).toBe(true);
    const zero=field.coloring!.contours.filter(c=>c.level===0);expect(zero.length).toBeGreaterThan(10);
    for(const c of zero)for(const [x,y,z] of c.points){expect(Math.hypot(x-.123,y-.234)).toBeCloseTo(.06,7);expect(z).toBe(0);}
    expect(field.notes.join(" ")).toContain("between display vertices");
  });
  it("keeps nonzero contour levels finite across an extreme signed field range",()=>{
    const plane=createGeometryObject("plane","scaled"),field=compute(plane,{formula:"10^308*x"});
    const levels=new Set(field.coloring!.contours.map(line=>line.level));expect(levels.size).toBeGreaterThan(3);
    expect(Array.from(levels).every(Number.isFinite)).toBe(true);
    expect(renderGeometryEvidence(field,{...DEFAULT_EVIDENCE_LAYER,quantity:"color"}).mesh.colors!.every(Number.isFinite)).toBe(true);
  });
  it("finds nonlinear zero loops on mesh-only box faces",()=>{
    const object=createGeometryObject("box","mesh-only");object.params.width=2;object.params.height=2;object.params.depth=.2;
    const field=compute(object,{formula:"(x-0.123)^2+(y-0.234)^2-0.0004",contourDetail:"fine"}),c=field.coloring!;
    expect(c.values.every(v=>v!==null&&v>0)).toBe(true);expect(c.contourSampling?.method).toBe("adaptive-triangle");
    const zero=c.contours.filter(line=>line.level===0);expect(zero.reduce((n,c)=>n+c.points.length-1,0)).toBeGreaterThan(20);
    for(const line of zero)for(const p of line.points){expect(Math.hypot(p[0]-.123,p[1]-.234)).toBeCloseTo(.02,7);expect(Math.abs(p[2])).toBeCloseTo(.1,6);}
  });
  it("keeps contours on a changed display surface instead of an unmatched source chart",()=>{
    const object=sphere(),mesh=meshFor(object);for(let i=0;i<mesh.positions.length;i+=3)mesh.positions[i]+=3;
    const field=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,formula:"z"}});
    expect(field.coloring!.method).toBe("display-mesh-scalar");expect(field.coloring!.contours.some(c=>c.level===0)).toBe(true);
    for(const c of field.coloring!.contours)for(const p of c.points)expect(p[0]).toBeGreaterThanOrEqual(2);
    expect(field.notes.join(" ")).toContain("do not fully match");
  });
  it("shows both signs and zero contours of torus xy",()=>{
    const field=compute(createGeometryObject("torus","ring"),{formula:"x*y"});const c=field.coloring!;
    expect(Math.min(...finiteValues(c.values))).toBeLessThan(0);expect(Math.max(...finiteValues(c.values))).toBeGreaterThan(0);
    expect(c.contours.some(l=>l.level===0)).toBe(true);for(const l of c.contours.filter(l=>l.level===0))for(const p of l.points)expect(Math.abs(p[0]*p[1])).toBeLessThan(1e-7);
  });
  it("supports source u,v and honestly rejects missing charts and invalid formulas",()=>{
    const plane=createGeometryObject("plane","plane"),field=compute(plane,{formula:"u+v",variables:"uv"});
    expect(finiteValues(field.coloring!.values)).toHaveLength(field.quality.length);
    expect(compute(createGeometryObject("box","box"),{formula:"u",variables:"uv"}).coloring!.values.every(v=>v===null)).toBe(true);
    expect(()=>compute(plane,{formula:"window.alert(1)"})).toThrow();
    expect(compute(plane,{formula:"sqrt(-1)"}).coloring!.values.every(v=>v===null)).toBe(true);
    expect(compute(plane,{formula:"1/(x-x)"}).coloring!.values.every(v=>v===null)).toBe(true);
  });
  it("keeps height and custom values at open boundaries where curvature is withheld",()=>{
    const plane=createGeometryObject("plane","sheet");plane.transform.rotation.x=90;plane.transform.position.z=2;
    const field=compute(plane,{mode:"height",axis:[0,0,5]});
    expect(finiteValues(field.coloring!.values).sort((a,b)=>a-b)).toEqual([1,1,3,3]);
    expect(field.coverage.valid).toBe(4);
    expect(compute(plane,{mode:"height",axis:[0,0,0]}).coloring!.values.every(v=>v===null)).toBe(true);
  });
  it("computes RGB normals and normal angles including sphere chart poles",()=>{
    const object=sphere();object.transform.rotation.z=35;
    const rgb=compute(object,{mode:"normal"}),angles=compute(object,{mode:"normal",normalMode:"angle",axis:[0,0,1],contours:false});
    expect(rgb.coloring!.rgb).toHaveLength(rgb.positions.length);expect(rgb.coloring!.values.every(v=>v!==null)).toBe(true);
    for(let i=0;i<angles.quality.length;i++){const z=angles.positions[i*3+2];expect(angles.coloring!.values[i]).toBeCloseTo(Math.acos(Math.max(-1,Math.min(1,z)))*180/Math.PI,3);}
    expect(rgb.coloring!.contours).toEqual([]);
  });
  it("keeps cylinder cap normals distinct and contours supported cap regions",()=>{
    const object=createGeometryObject("cylinder","caps"),normal=compute(object,{mode:"normal",contours:false}),mesh=meshFor(object);
    for(let i=0;i<normal.quality.length;i++)if(Math.abs(mesh.normals[i*3+1])>.9)expect(normal.normals[i*3+1]).toBeCloseTo(mesh.normals[i*3+1],6);
    const height=compute(object,{mode:"height",axis:[1,0,0]});expect(height.notes.join(" ")).toContain("cylinder caps");
    expect(height.coloring!.contours.some(c=>c.level===0&&c.points.every(p=>Math.abs(Math.abs(p[1])-1)<1e-8))).toBe(true);
  });
  it("shows shrinking longitude stretch and undefined polar distortion",()=>{
    const object=sphere(),field=compute(object,{mode:"distortion",distortion:"u",contours:false});
    for(let i=0;i<field.quality.length;i++){const z=field.positions[i*3+2],v=field.coloring!.values[i];if(Math.abs(z)>.999999)expect(v).toBeNull();else expect(v).toBeCloseTo(2*Math.PI*Math.sqrt(1-z*z),4);}
    const oblique=compute(object,{mode:"distortion",distortion:"obliqueness",contours:false});expect(finiteValues(oblique.coloring!.values).every(v=>v<1e-9)).toBe(true);
  });
  it("compares exact sphere arc distance with its chord and draws source/target/path",()=>{
    const object=sphere();object.params.radius=2;object.transform.position={x:10,y:-4,z:3};
    const field=compute(object,{mode:"distance",sourcePoint:[12,-4,3],targetPoint:[10,-2,3]});const c=field.coloring!;
    expect(c.pathLength).toBeCloseTo(Math.PI,10);expect(c.chordLength).toBeCloseTo(Math.sqrt(8),10);expect(c.method).toContain("analytic-sphere");
    expect(c.path).toHaveLength(129);expect(c.markers).toHaveLength(2);
    for(const p of c.path)expect(Math.hypot(p[0]-10,p[1]+4,p[2]-3)).toBeCloseTo(2,10);
    expect(compute(object,{mode:"distance",sourcePoint:null}).coloring!.values.every(v=>v===null)).toBe(true);
  });
  it.each(["plane","sphere"] as const)("measures %s distance bands and path against an analytic reference",kind=>{
    const object=createGeometryObject(kind,`accuracy-${kind}`);
    Object.assign(object.params,kind==="plane"?{width:4,height:4,widthSegments:8,heightSegments:8}:{widthSegments:32,heightSegments:16});
    const mesh=meshFor(object);
    const vertices=Array.from({length:mesh.positions.length/3},(_,i)=>new Vector3().fromArray(mesh.positions,i*3));
    const nearest=(target:Vector3)=>vertices.reduce((a,b)=>a.distanceToSquared(target)<=b.distanceToSquared(target)?a:b);
    const source=kind==="plane"?new Vector3(-1.71,-1.23,0):nearest(new Vector3(.9,.2,.4).normalize());
    const target=kind==="plane"?new Vector3(1.73,1.16,0):nearest(new Vector3(-.2,.8,-.5).normalize());
    const reference=(point:Vector3)=>kind==="plane"?source.distanceTo(point):Math.atan2(source.clone().cross(point).length(),source.dot(point));
    const referenceLength=reference(target);
    const planeNormal=source.clone().cross(target).normalize(),direction=target.clone().sub(source).normalize();
    const run=(distanceSolver:"automatic"|"triangles"|"edge-graph",distanceDetail:"balanced"|"fine")=>{
      const color=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",
        sourcePoint:source.toArray(),targetPoint:target.toArray(),contours:false,distanceSolver,distanceDetail}}).coloring!;
      expect(color.values.every(v=>v!==null)).toBe(true);
      const errors=color.values.map((value,i)=>Math.abs(value!-reference(vertices[i])));
      const points=color.path.map(p=>new Vector3(...p));
      const sampleDeviation=points.map(p=>kind==="sphere"?Math.abs(p.dot(planeNormal)):p.clone().sub(source).cross(direction).length());
      const stats={maxBand:Math.max(...errors),rmsBand:Math.sqrt(errors.reduce((sum,e)=>sum+e*e,0)/errors.length),
        lengthError:Math.abs(color.pathLength!-referenceLength),pathDeviation:Math.max(...sampleDeviation)};
      return {color,stats};
    };
    const analytic=run("automatic","balanced"),edge=run("edge-graph","balanced"),balanced=run("triangles","balanced"),fine=run("triangles","fine");
    const uniform=surfaceDistanceBands(mesh,source.toArray(),target.toArray(),"fine",false,"uniform");
    const adaptive=surfaceDistanceBands(mesh,source.toArray(),target.toArray(),"fine");
    function report(result:typeof uniform) {
      const errors=result.values.map((value,i)=>Math.abs(value!-reference(vertices[i])));
      return {max:Math.max(...errors),rms:Math.sqrt(errors.reduce((sum,e)=>sum+e*e,0)/errors.length),pathError:Math.abs(result.length!-referenceLength),nodes:result.nodes,links:result.links,crossings:result.crossings,crossingChecks:result.crossingChecks};
    }
    const baseline=report(uniform),refined=report(adaptive);
    expect(refined.nodes).toBe(baseline.nodes);
    expect(refined.links).toBeLessThanOrEqual(baseline.links);
    expect(refined.crossings).toBeGreaterThan(0);
    expect(refined.crossingChecks).toBeLessThanOrEqual(mesh.indices!.length/3*96);
    expect(refined.max).toBeLessThan(baseline.max*.8);
    expect(refined.rms).toBeLessThan(baseline.rms*.8);
    expect(refined.pathError).toBeLessThan(baseline.pathError);
    expect(fine.color.values).toEqual(adaptive.values);
    if(process.env.MATH3D_MEASURE_GEODESICS==="1"){
      const times={uniform:[] as number[],adaptive:[] as number[]};
      for(let i=0;i<16;i++)for(const mode of i%2===0?["uniform","adaptive"] as const:["adaptive","uniform"] as const){
        const begin=performance.now();surfaceDistanceBands(mesh,source.toArray(),target.toArray(),"fine",false,mode);
        if(i>=4)times[mode].push(performance.now()-begin);
      }
      const median=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
      console.info(kind,baseline,refined,{uniformMs:median(times.uniform),adaptiveMs:median(times.adaptive)});
    }
    expect(analytic.color.method).toBe(`analytic-${kind}-surface-distance`);
    expect(analytic.stats.maxBand).toBeLessThan(1e-12);
    expect(analytic.stats.lengthError).toBeLessThan(1e-12);
    expect(analytic.stats.pathDeviation).toBeLessThan(1e-12);
    expect(fine.stats.maxBand).toBeLessThan(balanced.stats.maxBand);
    expect(fine.stats.rmsBand).toBeLessThan(edge.stats.rmsBand);
    expect(fine.stats.lengthError/referenceLength).toBeLessThan(.02);
    expect(fine.stats.pathDeviation).toBeLessThan(.1);
  },30000);
  it("routes around a trimmed hole even when all display vertices match a native plane",()=>{
    const object=createGeometryObject("plane","trimmed-plane");
    const mesh={positions:Float32Array.from([-1,-1,0,1,-1,0,1,1,0,-1,1,0,-.25,-.25,0,.25,-.25,0,.25,.25,0,-.25,.25,0]),
      indices:Uint32Array.from([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7])};
    const sourcePoint:[number,number,number]=[-.75,0,0],targetPoint:[number,number,number]=[.75,0,0];
    const c=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,
      colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint,targetPoint,distanceDetail:"fine"}}).coloring!;
    const exact=.5+Math.sqrt(1.25);
    expect(c.method).toBe("triangle-interior-graph-approximation");
    // The preview may overestimate a path that crosses edges between graph samples.
    expect(c.pathLength!).toBeGreaterThanOrEqual(exact-1e-10);
    expect(c.pathLength!).toBeLessThan(exact*1.16);
    expect(c.pathLength!).toBeGreaterThan(c.chordLength!);
    const crossesHole=(a:number[],b:number[])=>{
      let entry=0,exit=1;
      const halfWidth=.25-1e-10;
      for(let axis=0;axis<2;axis++){
        const delta=b[axis]-a[axis];
        if(Math.abs(delta)<1e-14){if(Math.abs(a[axis])>=halfWidth)return false;continue;}
        const low=(-halfWidth-a[axis])/delta,high=(halfWidth-a[axis])/delta;
        entry=Math.max(entry,Math.min(low,high));exit=Math.min(exit,Math.max(low,high));
      }
      return entry<exit;
    };
    expect(c.contours.length).toBeGreaterThan(0);
    for(const line of [c.path,...c.contours.map(contour=>contour.points)]){
      for(let i=1;i<line.length;i++)expect(crossesHole(line[i-1],line[i])).toBe(false);
    }
    const previewLength=c.path.slice(1).reduce((sum,p,i)=>sum+new Vector3(...p).distanceTo(new Vector3(...c.path[i])),0);
    expect(c.pathLength).toBeCloseTo(previewLength,10);
    const cache=prepareSurfaceDistanceBands(mesh,sourcePoint,"fine",true);
    const sameSidePoint:[number,number,number]=[-.75,.5,0];
    const sameSide=cache.query(sameSidePoint),acrossHole=cache.query(targetPoint);
    expect(sameSide.length).toBeCloseTo(.5,12);
    expect(acrossHole.length).toBeCloseTo(c.pathLength!,12);
    expect(acrossHole.path).toEqual(c.path);
    for(const line of [sameSide.path,acrossHole.path]){
      for(let i=1;i<line.length;i++)expect(crossesHole(line[i-1],line[i])).toBe(false);
    }

    const config:SurfaceColorConfig={...c.config,distanceSolver:"triangles",keepDistanceSource:true};
    const verify=(destination:[number,number,number],worldPath:number[][],length:number)=>{
      const field=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,colorBy:{...config,targetPoint:destination}});
      expect(pinDistanceRoute(field.coloring)).toBeNull();
      const {native}=cache.query(destination);
      return completeContinuousSurfacePath(field,native,{ok:true,method:"cgal-surface-shortest-path",sourceIndex:0,
        source:native.request.sources[0],target:native.request.target,
        polyline:worldPath.map(point=>point.map((v,i)=>(v-native.origin[i])/native.scale)),length:length/native.scale});
    };
    const first=verify(targetPoint,[sourcePoint,[-.25,-.25,0],[.25,-.25,0],targetPoint],exact);
    const second=verify(sameSidePoint,[sourcePoint,sameSidePoint],.5);
    const pinned=pinDistanceRoute(first.coloring)!;
    expect(pinned).toMatchObject({length:expect.closeTo(exact,10),chord:1.5,detour:expect.closeTo(exact-1.5,10)});
    expect(distanceRouteMeasurements(second.coloring)).toEqual({length:expect.closeTo(.5,12),chord:expect.closeTo(.5,12),detour:0});
    const settings={...DEFAULT_EVIDENCE_LAYER,quantity:"color" as const,enabled:true};
    const compare=renderGeometryEvidence(second,settings,pinned);
    const routes=compare.lines.filter(line=>line.color===DISTANCE_ROUTE_A_COLOR||line.color===DISTANCE_ROUTE_B_COLOR);
    expect(routes.map(route=>route.color)).toEqual([DISTANCE_ROUTE_A_COLOR,DISTANCE_ROUTE_B_COLOR]);
    for(const route of routes)for(const line of route.lines){
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        expect(crossesHole([a.x,a.y,a.z],[b.x,b.y,b.z])).toBe(false);
      }
    }
    expect(renderGeometryEvidence(first,settings,pinned).lines.some(line=>line.color===DISTANCE_ROUTE_B_COLOR)).toBe(false);
    const disconnected=completeContinuousSurfacePath(second,sameSide.native,{ok:false,disconnected:true,error:"disconnected"});
    expect(distanceRouteMeasurements(disconnected.coloring)).toBeNull();
    expect(renderGeometryEvidence(disconnected,settings,pinned).lines.filter(line=>line.color===DISTANCE_ROUTE_A_COLOR||line.color===DISTANCE_ROUTE_B_COLOR))
      .toEqual([routes[0]]);
  });
  it("falls back to display distances when triangles have been removed from a native sphere",()=>{
    const object=sphere(),mesh=meshFor(object);
    mesh.indices=mesh.indices!.slice(3);
    const c=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,
      colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[-1,0,0],contours:false}}).coloring!;
    expect(c.method).toBe("triangle-interior-graph-approximation");
    expect(c.notes.join(" ")).toContain("requires the complete native tessellation");
  });
  it("retains analytic sidewall distances for a complete native cylinder",()=>{
    const object=createGeometryObject("cylinder","complete-cylinder");
    object.params.heightSegments=4;object.params.radialSegments=32;
    const c=compute(object,{mode:"distance",sourcePoint:[1,-.5,0],targetPoint:[0,.5,-1],contours:false}).coloring!;
    expect(c.method).toBe("analytic-cylinder-surface-distance");
    expect(c.pathLength).toBeCloseTo(Math.hypot(Math.PI/2,1),12);
  });
  it("discloses sampled surface-graph approximation and leaves disconnected components undefined",()=>{
    const mesh={positions:Float32Array.from([0,0,0,1,0,0,0,1,0, 5,0,0,6,0,0,5,1,0]),indices:Uint32Array.from([0,1,2,3,4,5])};
    const field=computeGeometryColorField({sourceId:"mesh",sourceRevision:0,object:null,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[.1,0,0],targetPoint:[0,1,0]}});
    [.1,.9,Math.hypot(.1,1)].forEach((v,i)=>expect(field.coloring!.values[i]).toBeCloseTo(v,12));expect(field.coloring!.values.slice(3)).toEqual([null,null,null]);expect(field.coloring!.pathLength).toBeCloseTo(Math.hypot(.1,1),10);expect(field.coloring!.method).toContain("triangle-interior-graph-approximation");
    expect(field.notes.join(" ")).toContain("not an exact continuous distance field");
  });
  it("draws low distance contours around an interior source before reaching a display vertex",()=>{
    const mesh={positions:Float32Array.from([-1,-1,0,1,-1,0,0,1,0, 5,0,0,6,0,0,5,1,0]),indices:Uint32Array.from([0,1,2,3,4,5])};
    const computeDistance=(targetPoint:[number,number,number]|null)=>computeGeometryColorField({sourceId:"mesh",sourceRevision:1,object:null,mesh,
      colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[0,0,0],targetPoint}});
    const field=computeDistance(null),color=field.coloring!;
    const low=color.contours.filter(line=>Math.abs(line.level-Math.SQRT2/8)<1e-12);
    expect(low).toHaveLength(1);expect(low[0].points[0]).toEqual(low[0].points.at(-1));
    expect(low[0].points.length).toBeGreaterThan(4);
    for(const [x,y,z] of low[0].points){expect(Math.hypot(x,y)).toBeCloseTo(low[0].level,12);expect(z).toBe(0);}
    expect(computeDistance([.2,.1,0]).coloring!.contours).toEqual(color.contours);
    expect(color.contours.every(line=>line.points.every(p=>p[0]<2))).toBe(true);
    const rendering=renderGeometryEvidence(field,{...DEFAULT_EVIDENCE_LAYER,quantity:"color",rangeMode:"auto"});
    expect(rendering.range.min).toBe(0);expect(rendering.mesh.positions).toHaveLength(mesh.positions.length);
  });
  it("joins the first distance ring across an edge pick shared by folded faces",()=>{
    const mesh={positions:Float32Array.from([0,0,0,1,0,0,0,1,0,0,0,1]),indices:Uint32Array.from([0,1,2,1,0,3])};
    const color=computeGeometryColorField({sourceId:"fold",sourceRevision:1,object:null,mesh,
      colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[.4,0,0]}}).coloring!;
    const firstLevel=Math.hypot(.4,1)/8;
    const ring=color.contours.filter(line=>Math.abs(line.level-firstLevel)<1e-12);
    expect(ring).toHaveLength(1);expect(ring[0].points[0]).toEqual(ring[0].points.at(-1));
    expect(ring[0].points.some(([,y])=>y>0)).toBe(true);
    expect(ring[0].points.some(([,,z])=>z>0)).toBe(true);
    for(const [,y,z] of ring[0].points)expect(Math.min(y,z)).toBeCloseTo(0,12);
  });
  it("computes oriented exact-sphere reference errors and marks the largest sample",()=>{
    const object=sphere();object.params.radius=1.1;const reference=sphere();reference.id="reference";
    const field=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh:meshFor(object),colorBy:{...DEFAULT_SURFACE_COLOR,mode:"deviation",referenceId:reference.id},reference:{sourceId:reference.id,sourceRevision:3,object:reference,mesh:meshFor(reference)}});
    for(const v of field.coloring!.values)expect(v).toBeCloseTo(.1,6);
    expect(field.coloring!.markers[0].label).toContain("Largest sampled");expect(field.coloring!.reference).toMatchObject({sourceRevision:3,sourceId:"reference"});
    object.params.radius=.9;const inner=computeGeometryColorField({sourceId:object.id,sourceRevision:8,object,mesh:meshFor(object),colorBy:{...DEFAULT_SURFACE_COLOR,mode:"deviation"},reference:{sourceId:"reference",sourceRevision:3,object:reference,mesh:meshFor(reference)}});
    expect(finiteValues(inner.coloring!.values).every(v=>v<0)).toBe(true);
  });
  it.each([[0,1,2,0,2,3],[0,1,3,1,2,3]].map(indices=>({indices})))(
    "clips the real signed plane-reference field independently of the sheet diagonal ($indices)",({indices})=>{
      const reference=createGeometryObject("plane","reference");
      reference.params.width=4;reference.params.height=4;
      const mesh={positions:Float32Array.from([0,-1,-1,0,1,-1,0,1,1,0,-1,1]),indices:Uint32Array.from(indices)};
      const field=computeGeometryColorField({sourceId:"sheet",sourceRevision:7,object:null,mesh,
        colorBy:{...DEFAULT_SURFACE_COLOR,mode:"deviation",referenceId:reference.id,contours:false},
        reference:{sourceId:reference.id,sourceRevision:3,object:reference,mesh:meshFor(reference)}});
      expect(field.coloring?.method).toBe("analytic-oriented-plane-reference");
      expect(field.coloring?.values).toEqual([-1,-1,1,1]);
      expect(estimateDeviationToleranceAreas(field.positions,field.indices,field.coloring!.values,.5))
        .toEqual({within:2,below:1,above:1,unqualified:0,total:4});
    },
  );
  it("does not invent an inside/outside sign for an open triangle reference",()=>{
    const object=sphere(),reference=createGeometryObject("plane","open");
    const field=computeGeometryColorField({sourceId:object.id,sourceRevision:0,object,mesh:meshFor(object),colorBy:{...DEFAULT_SURFACE_COLOR,mode:"deviation"},reference:{sourceId:reference.id,sourceRevision:0,object:null,mesh:meshFor(reference)}});
    expect(field.coloring!.values.every(v=>v===null)).toBe(true);expect(field.notes.join(" ")).toContain("closed");
  });
  it("qualifies opposite walls on a sphere and rejects intersecting closed boundaries",()=>{
    const object=sphere(),field=compute(object,{mode:"thickness",contours:false});
    expect(finiteValues(field.coloring!.values).length,JSON.stringify(field.notes)).toBeGreaterThan(field.quality.length*.8);
    for(const v of finiteValues(field.coloring!.values))expect(v).toBeCloseTo(2,1);
    const a=new BoxGeometry(2,2,2),b=new BoxGeometry(2,2,2);b.translate(.5,.4,.3);
    const positions=[...a.getAttribute("position").array,...b.getAttribute("position").array],offset=a.getAttribute("position").count;
    const spatial=new SurfaceColorSpatial({positions:Float32Array.from(positions),indices:Uint32Array.from([...a.index!.array,...Array.from(b.index!.array,i=>i+offset)])});
    expect(spatial.closedOriented).toBe(false);expect(spatial.reason).toContain("Intersecting");
    b.translate(1.5,1.6,1.7);const pinched=new SurfaceColorSpatial({positions:Float32Array.from([...a.getAttribute("position").array,...b.getAttribute("position").array]),indices:Uint32Array.from([...a.index!.array,...Array.from(b.index!.array,i=>i+offset)])});
    expect(pinched.closedOriented).toBe(false);a.dispose();b.dispose();
  });
  it("keeps thickness undefined on open surfaces",()=>{
    const field=compute(createGeometryObject("plane","open"),{mode:"thickness"});expect(field.coloring!.values.every(v=>v===null)).toBe(true);
  });
  it("finds the opposite wall of a closed hollow shell and rejects reversed walls",()=>{
    const outer=new BoxGeometry(4,4,4),inner=new BoxGeometry(3,3,3);
    const op=Array.from(outer.getAttribute("position").array),ip=Array.from(inner.getAttribute("position").array),oi=Array.from(outer.index!.array),ii=Array.from(inner.index!.array);
    const reversed=ii.map((_,i)=>ii[Math.floor(i/3)*3+(i%3===1?2:i%3===2?1:0)]+op.length/3);
    const shell=new SurfaceColorSpatial({positions:Float32Array.from([...op,...ip]),indices:Uint32Array.from([...oi,...reversed])});
    expect(shell.closedOriented).toBe(true);expect(shell.thickness(new Vector3(2,0,0),new Vector3(1,0,0))).toBeCloseTo(.5,6);
    expect(shell.thickness(new Vector3(1.5,0,0),new Vector3(-1,0,0))).toBeCloseTo(.5,6);
    expect(shell.deviation(new Vector3(1.75,0,0))).toBeCloseTo(-.25,6);
    expect(shell.deviation(new Vector3(0,0,0))).toBeCloseTo(1.5,6);
    const wrong=new SurfaceColorSpatial({positions:Float32Array.from([...op,...ip]),indices:Uint32Array.from([...oi,...ii.map(i=>i+op.length/3)])});
    expect(wrong.thickness(new Vector3(2,0,0),new Vector3(1,0,0))).toBeNull();
    outer.dispose();inner.dispose();
  });
  it("withholds stale path, range and probe readouts during source or reference recomputation",()=>{
    const object=sphere(),field=compute(object);field.coloring!.pathLength=123.456;field.coloring!.chordLength=100;
    const html=renderToStaticMarkup(createElement(GeometryEvidenceLayersPanel,{field,settings:{...DEFAULT_EVIDENCE_LAYER,quantity:"color",colorBy:field.coloring!.config},onChange:()=>{},onCompute:()=>{},busy:true,error:"",stale:true,probeIndex:0,onProbeIndex:()=>{},pinnedRoute:null,onPinRoute:()=>{},onClearPinnedRoute:()=>{}}));
    expect(html).toContain("Source, settings or reference changed");expect(html).not.toContain("123.456");expect(html).not.toContain('data-testid="geometry-evidence-probe"');expect(html).not.toContain('aria-label="Range"');
  });
  it("refines a torus path on its smooth source while retaining sampled triangle bands",()=>{
    const object=createGeometryObject("torus","smooth-torus");object.params={...object.params,radius:2,tube:.5,radialSegments:16,tubularSegments:32};
    const field=compute(object,{mode:"distance",sourcePoint:[2.5,0,0],targetPoint:[2.5/Math.SQRT2,2.5/Math.SQRT2,0],contours:false}),c=field.coloring!;
    expect(c.smoothPath?.status).toBe("ready");expect(c.pathLength).toBeCloseTo(2.5*Math.PI/4,4);expect(c.method).toContain("triangle-interior");
    for(const [x,y,z]of c.path)expect((Math.hypot(x,y)-2)**2+z*z).toBeCloseTo(.25,10);
    const saved=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:DEFAULT_GEOMETRY_STUDY_SETTINGS,
      layer:{...DEFAULT_EVIDENCE_LAYER,enabled:true,sourceId:object.id,quantity:"color",colorBy:c.config},field,results:createGeometryAnalysisResultStore(),revisions:{[object.id]:7}});
    expect(restoreGeometryStudy(saved)?.field?.coloring?.smoothPath).toEqual(c.smoothPath);
    saved.field.coloring.smoothPath.refinementChange=NaN;expect(restoreGeometryStudy(saved)?.field).toBeNull();
    const explicit=compute(object,{...c.config,distanceSolver:"triangles"});expect(explicit.coloring?.smoothPath).toBeUndefined();
  });
  it("withholds a smooth candidate crossing a removed torus region",()=>{
    const object=createGeometryObject("torus","trimmed-torus");object.params={...object.params,radius:2,tube:.5,radialSegments:16,tubularSegments:32};
    const mesh=meshFor(object),indices=Array.from(mesh.indices!),kept:number[]=[];
    for(let i=0;i<indices.length;i+=3){const face=indices.slice(i,i+3),angles=face.map(id=>(Math.atan2(mesh.positions[id*3+1],mesh.positions[id*3])+2*Math.PI)%(2*Math.PI));
      if(!angles.every(u=>u>=Math.PI/8-1e-6&&u<=3*Math.PI/8+1e-6))kept.push(...face);}
    mesh.indices=Uint32Array.from(kept);
    const c=computeGeometryColorField({sourceId:object.id,sourceRevision:7,object,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[2.5,0,0],targetPoint:[0,2.5,0],contours:false}}).coloring!;
    expect(c.smoothPath?.status).toBe("unavailable");expect(c.smoothPath?.message).toContain("represented source region");expect(c.pathLength!).toBeGreaterThan(6);
  });
  it("keeps partial torus charts open and maps their negative world angles correctly",()=>{
    const object=createGeometryObject("torus","partial-torus");object.params={...object.params,radius:2,tube:.5,arc:1.5*Math.PI,radialSegments:16,tubularSegments:32};
    const d=geometryReportObjectSurface(object)!;expect(d.domain.u.periodic).toBe(false);expect(d.domain.u.seam).toBe("none");
    const c=compute(object,{mode:"distance",sourcePoint:[2.5,0,0],targetPoint:[0,-2.5,0],contours:false}).coloring!;
    expect(c.smoothPath?.status).toBe("ready");expect(c.pathLength!).toBeGreaterThan(6);
    expect(c.path.some(([x])=>x<-1)).toBe(true);
  });
  it("allows explicit graph previews on analytic sources and preserves tiny mesh distances",()=>{
    const analytic=compute(sphere(),{mode:"distance",sourcePoint:[0,0,1],targetPoint:[1,0,0],distanceSolver:"edge-graph",contours:false});
    expect(analytic.method).toContain("edge-graph");
    const scale=1e-20,mesh={positions:Float32Array.from([0,0,0,scale,0,0,scale,scale,0,0,scale,0]),indices:Uint32Array.from([0,1,2,0,2,3])};
    const field=computeGeometryColorField({sourceId:"tiny",sourceRevision:1,object:null,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[0,0,0],targetPoint:[scale,scale,0],contours:false}});
    expect(field.coloring!.pathLength!/scale).toBeCloseTo(Math.SQRT2,6);
    expect(new Set(field.coloring!.values).size).toBeGreaterThan(1);
  });
  it("round-trips color settings, dependencies and contours and rejects corrupt samples",()=>{
    const object=sphere(),field=compute(object,{contourDetail:"fine"}),layer={...DEFAULT_EVIDENCE_LAYER,enabled:true,sourceId:object.id,quantity:"color" as const,colorBy:field.coloring!.config};
    const saved=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:DEFAULT_GEOMETRY_STUDY_SETTINGS,layer,field,results:createGeometryAnalysisResultStore(),revisions:{[object.id]:7}});
    const restored=restoreGeometryStudy(saved)!;expect(restored.field?.coloring).toEqual(field.coloring);expect(restored.layer.colorBy).toEqual(layer.colorBy);
    expect(restored.field?.coloring?.contourSampling?.detail).toBe("fine");
    expect(restored.layer.deviationTolerance).toBeUndefined();
    expect(restoreGeometryStudy({...saved,layer:{...saved.layer,deviationTolerance:0}})?.layer.deviationTolerance).toBe(0);
    expect(restoreGeometryStudy({...saved,layer:{...saved.layer,deviationTolerance:-1}})?.layer.deviationTolerance).toBeNull();
    const corrupt=structuredClone(saved);corrupt.field.coloring.contourSampling.evaluations=-1;expect(restoreGeometryStudy(corrupt)!.field).toBeNull();
    const legacy=structuredClone(saved);legacy.field.coloring.key=JSON.stringify(legacy.field.coloring.config);
    expect(restoreGeometryStudy(legacy)!.field).toBeNull();expect(restoreGeometryStudy(legacy)!.layer.colorBy?.contourDetail).toBe("fine");
    saved.field.coloring.values.pop();expect(restoreGeometryStudy(saved)!.field).toBeNull();
  });
});
