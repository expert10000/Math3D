import {constant,items} from "./nativePlotSyntax";

export type SolidPoint=[number,number,number];
export type SolidFrame=[SolidPoint,SolidPoint,SolidPoint];
type Shape="Sphere"|"Cuboid";
export type NativeSolid={
  shape:Shape;center:SolidPoint;axes:SolidFrame;size:SolidPoint;
  color?:string;opacity?:number;
};
export type NativeSolidScene={kind:"Graphics3D";objects:NativeSolid[];source:string};
export const solidExamples=[
  "Graphics3D[{Sphere[{0,0,0},1],Cuboid[{2,0,0},{3,1,2}]}]"
] as const;

const identity=():SolidFrame=>[[1,0,0],[0,1,0],[0,0,1]];
const triple=(f:(i:number)=>number):SolidPoint=>[f(0),f(1),f(2)];
const add=(a:SolidPoint,b:SolidPoint)=>triple(i=>a[i]+b[i]);
const sub=(a:SolidPoint,b:SolidPoint)=>triple(i=>a[i]-b[i]);
const mul=(a:SolidPoint,s:number)=>triple(i=>a[i]*s);
export function solidWorld(s:NativeSolid,local:SolidPoint):SolidPoint{
  return triple(i=>s.center[i]+s.axes.reduce((sum,v,j)=>sum+v[i]*local[j],0));
}

export function solidMeasures(s:NativeSolid){
  const [w,h,d]=s.size,r=w/2;
  if(s.shape==="Sphere")return {volume:4*Math.PI*r**3/3,area:4*Math.PI*r*r,centroid:s.center};
  return {volume:w*h*d,area:2*(w*h+h*d+w*d),centroid:s.center};
}

export function runSolidCommand(source:string):NativeSolidScene{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("3D command exceeds 256 tokens.");
  function number(row:string[]){return constant(row);}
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
    throw Error("Unsupported 3D head "+shape+".");
  }
  const objects=read(tokens,{});
  if(!objects.length||objects.length>16)throw Error("Use 1 to 16 primitives.");
  for(const s of objects){
    if(s.size.some(x=>!(x>0))||[...s.center,...s.size].some(x=>!Number.isFinite(x)||Math.abs(x)>1e9))
      throw Error("Use positive dimensions and finite coordinates within the 3D workspace.");
  }
  return {kind:"Graphics3D",source,objects};
}
