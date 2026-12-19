import {boundConstant,constant,heads,items,starts} from "./nativePlotSyntax";

export type SolidPoint=[number,number,number];
export type SolidFrame=[SolidPoint,SolidPoint,SolidPoint];
type Shape="Sphere"|"Cuboid"|"Cylinder"|"Cone"|"Tube"|"Line"|"Point"|"Polygon";
export type NativeSolid={
  shape:Shape;center:SolidPoint;axes:SolidFrame;size:SolidPoint;
  /** World vertices for points, paths and polygon boundaries. */
  vertices?:SolidPoint[];
  color?:string;opacity?:number;
};
export type NativeSolidScene={kind:"Graphics3D";objects:NativeSolid[];source:string;control?:{symbol:string;min:number;max:number;value:number}};
export const solidExamples=[
  "Graphics3D[{Sphere[{0,0,0},1],Cuboid[{2,0,0},{3,1,2}]}]",
  "Graphics3D[{Cylinder[{{0,0,0},{0,0,2}},1],Cone[{{0,0,2},{0,0,4}},1]}]",
  "Graphics3D[{Tube[{{0,0,0},{1,0,0},{1,1,1}},.12],Point[{0,1,1}],Polygon[{{0,0,0},{1,0,0},{0,1,0}}]}]",
  "Show[Graphics3D[Rotate[Cuboid[],Pi/4,{0,0,1}]],Graphics3D[Translate[Sphere[],{2,0,0}]]]",
  "Manipulate[Graphics3D[Sphere[{0,0,0},r]],{r,.5,5}]"
] as const;

const identity=():SolidFrame=>[[1,0,0],[0,1,0],[0,0,1]];
const triple=(f:(i:number)=>number):SolidPoint=>[f(0),f(1),f(2)];
const add=(a:SolidPoint,b:SolidPoint)=>triple(i=>a[i]+b[i]);
const sub=(a:SolidPoint,b:SolidPoint)=>triple(i=>a[i]-b[i]);
const mul=(a:SolidPoint,s:number)=>triple(i=>a[i]*s);
const dot=(a:SolidPoint,b:SolidPoint)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a:SolidPoint,b:SolidPoint):SolidPoint=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function normalize(a:SolidPoint){
  const n=Math.hypot(...a);
  if(!(n>1e-12))throw Error("Use a nonzero axis and distinct adjacent points.");
  return mul(a,1/n);
}
function frame(axis:SolidPoint):SolidFrame{
  const y=normalize(axis),x=normalize(cross(y,Math.abs(y[2])<.9?[0,0,1]:[1,0,0]));
  return [x,y,cross(x,y)];
}
export const solidVectors={add,sub,mul,dot,cross,normalize,frame};
function validatePolygon(vertices:SolidPoint[]){
  const [a,b,c]=vertices,n=normalize(cross(sub(b,a),sub(c,a)));
  for(const v of vertices)if(Math.abs(dot(n,sub(v,a)))>1e-9)throw Error("Use coplanar vertices.");
  for(let i=0;i<vertices.length;i++){
    const start=vertices[i],end=vertices[(i+1)%vertices.length];
    for(const v of vertices)if(v!==start&&v!==end&&dot(n,cross(sub(end,start),sub(v,start)))<=0)
      throw Error("Use a strictly convex ordered polygon.");
  }
}
export function solidWorld(s:NativeSolid,local:SolidPoint):SolidPoint{
  return triple(i=>s.center[i]+s.axes.reduce((sum,v,j)=>sum+v[i]*local[j],0));
}

export function solidMeasures(s:NativeSolid){
  const [w,h,d]=s.size,r=w/2;
  if(s.shape==="Sphere")return {volume:4*Math.PI*r**3/3,area:4*Math.PI*r*r,centroid:s.center};
  if(s.shape==="Cylinder")return {volume:Math.PI*r*r*h,area:2*Math.PI*r*(r+h),centroid:s.center};
  if(s.shape==="Cone")return {volume:Math.PI*r*r*h/3,area:Math.PI*r*(r+Math.hypot(r,h)),centroid:solidWorld(s,[0,-h/4,0])};
  if(s.shape!=="Cuboid")return null;
  return {volume:w*h*d,area:2*(w*h+h*d+w*d),centroid:s.center};
}

function bounds(s:NativeSolid){
  const r=s.size[0]/2;
  function range(i:number){
    if(s.vertices){
      const values=s.vertices.map(v=>v[i]),pad=s.shape==="Tube"?r:0;
      return [Math.min(...values)-pad,Math.max(...values)+pad];
    }
    if(s.shape==="Cone"||s.shape==="Cylinder"){
      const dy=s.axes[1][i],base=s.center[i]-dy*s.size[1]/2,top=s.center[i]+dy*s.size[1]/2;
      const radial=r*Math.sqrt(Math.max(0,1-dy*dy)),end=s.shape==="Cone"?0:radial;
      return [Math.min(base-radial,top-end),Math.max(base+radial,top+end)];
    }
    const extent=s.shape==="Sphere"?r:s.axes.reduce((a,v,j)=>a+Math.abs(v[i])*s.size[j]/2,0);
    return [s.center[i]-extent,s.center[i]+extent];
  }
  return [range(0),range(1),range(2)];
}
function midpoint(objects:NativeSolid[]){
  if(!objects.length)throw Error("Expected geometry.");
  const boxes=objects.map(bounds);
  return triple(i=>(Math.min(...boxes.map(b=>b[i][0]))+Math.max(...boxes.map(b=>b[i][1])))/2);
}
function rotate(v:SolidPoint,n:SolidPoint,t:number){
  const c=Math.cos(t);
  return add(add(mul(v,c),mul(cross(n,v),Math.sin(t))),mul(n,dot(n,v)*(1-c)));
}

export function runSolidCommand(source:string,setting?:number):NativeSolidScene{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("3D command exceeds 256 tokens.");
  let control:NativeSolidScene["control"],body:string[]=tokens;
  if(tokens[0]==="Manipulate"){
    const [expression,range]=items(tokens.slice(1),"[",2);
    const [name,a,b]=items(range,"{",3),symbol=name[0],min=constant(a),max=constant(b),value=setting??min;
    if(name.length!==1||!starts.test(symbol)||heads.has(symbol)||["Pi","I","E"].includes(symbol)||
      !expression.includes(symbol)||!(min<max)||!Number.isFinite(max-min)||!Number.isFinite(value)||value<min||value>max)
      throw Error("Invalid 3D control or range.");
    control={symbol,min,max,value};body=expression;
  }else if(setting!==undefined)throw Error("Expected Manipulate.");
  function number(row:string[]){
    return control?boundConstant(row,[control.symbol],["("+control.value+")"]):constant(row);
  }
  function point(row:string[]):SolidPoint{
    const [x,y,z]=items(row,"{",3).map(number);
    return [x,y,z];
  }
  type Style=Pick<NativeSolid,"color"|"opacity">;
  function unit(row:string[]){
    const n=number(row);
    if(n<0||n>1)throw Error("Use color and opacity components in [0,1].");
    return n;
  }
  function read(row:string[],style:Style):NativeSolid[]{
    if(row[0]==="{"){
      const local={...style};
      return items(row,"{").flatMap(part=>read(part,local));
    }
    const shape=row[0],args=row.slice(1);
    if(shape==="Graphics3D")return read(items(args,"[",1)[0],{...style});
    if(shape==="RGBColor"){
      style.color="#"+items(args,"[",3).map(unit).map(x=>Math.round(255*x).toString(16).padStart(2,"0")).join("");
      return [];
    }
    if(shape==="Opacity"){style.opacity=unit(items(args,"[",1)[0]);return [];}
    const values=args.length===2&&args[0]==="["&&args[1]==="]"?[]:items(args,"[");
    if(shape==="Show"){
      if(!values.length||values.some(v=>v[0]!=="Graphics3D"))throw Error("Combine Graphics3D values with Show.");
      return values.flatMap(v=>read(v,{...style}));
    }
    if(shape==="Translate"||shape==="Scale"||shape==="Rotate"){
      const required=shape==="Rotate"?3:2;
      if(values.length<required||values.length>required+(shape==="Translate"?0:1))throw Error("Invalid "+shape+" arguments.");
      const children=read(values[0],{...style});
      const delta:SolidPoint=shape==="Translate"?point(values[1]):[0,0,0];
      const origin=values[required]?point(values[required]):midpoint(children);
      const scale=shape==="Scale"?number(values[1]):1;
      if(!(scale>0))throw Error("Use a positive uniform scale.");
      const axis=shape==="Rotate"?normalize(point(values[2])):null,angle=axis?number(values[1]):0;
      const turn=(v:SolidPoint)=>axis?rotate(v,axis,angle):v;
      const map=(v:SolidPoint)=>axis||shape==="Scale"?add(origin,mul(turn(sub(v,origin)),scale)):add(v,delta);
      return children.map(s=>({...s,center:map(s.center),axes:s.axes.map(turn) as SolidFrame,size:mul(s.size,scale),
        ...(s.vertices?{vertices:s.vertices.map(map)}:{})}));
    }
    if(shape==="Sphere"||shape==="Cuboid"){
      if(values.length>2)throw Error("Use up to two primitive arguments.");
      const a:SolidPoint=values.length?point(values[0]):[0,0,0];
      if(shape==="Sphere"){
        const r=values.length===2?number(values[1]):1;
        return [{...style,shape,center:a,axes:identity(),size:[2*r,2*r,2*r]}];
      }
      const b:SolidPoint=values.length===2?point(values[1]):add(a,[1,1,1]);
      return [{...style,shape,center:mul(add(a,b),.5),axes:identity(),size:triple(i=>Math.abs(b[i]-a[i]))}];
    }
    if(shape==="Cone"||shape==="Cylinder"){
      if(values.length>2)throw Error("Expected an endpoint pair and optional radius.");
      const [a,b]=values.length?items(values[0],"{",2).map(point):[[0,0,-1],[0,0,1]] as SolidPoint[];
      const axis=sub(b,a),r=values.length===2?number(values[1]):1;
      return [{...style,shape,center:mul(add(a,b),.5),axes:frame(axis),size:[2*r,Math.hypot(...axis),2*r]}];
    }
    if(shape==="Tube"||shape==="Point"||shape==="Line"||shape==="Polygon"){
      if(!values.length||values.length>(shape==="Tube"?2:1))throw Error("Invalid primitive arguments.");
      const vertices=shape==="Point"&&values[0][1]!=="{"?[point(values[0])]:items(values[0],"{").map(point);
      if(vertices.length<(shape==="Polygon"?3:shape==="Point"?1:2))throw Error("Too few vertices.");
      if(shape==="Polygon")validatePolygon(vertices);
      if(shape==="Tube"||shape==="Line"){
        const directions=vertices.slice(1).map((p,i)=>normalize(sub(p,vertices[i])));
        directions.slice(1).forEach((v,i)=>normalize(add(v,directions[i])));
      }
      const r=values[1]?number(values[1]):shape==="Point"?.045:shape==="Line"?.012:.05;
      const center=triple(i=>vertices.reduce((a,p)=>a+p[i],0)/vertices.length);
      return [{...style,shape,vertices,center,axes:identity(),size:[2*r,2*r,2*r]}];
    }
    throw Error("Unsupported 3D head "+shape+".");
  }
  const objects=read(body,{});
  if(!objects.length||objects.length>16)throw Error("Use 1 to 16 primitives.");
  for(const s of objects){
    if(s.size.some(x=>!(x>0))||[...s.center,...s.size,...(s.vertices??[]).flat()].some(x=>!Number.isFinite(x)||Math.abs(x)>1e9))
      throw Error("Use positive dimensions and finite coordinates within the 3D workspace.");
  }
  return {kind:"Graphics3D",source,objects,...(control?{control}:{})};
}
