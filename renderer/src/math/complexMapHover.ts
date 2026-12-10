import type { MapValue } from './complexMapInspection';

export type ComplexMapHoverIndex = { points:Float64Array; bounds:Float64Array; children:Int32Array; samples:Uint32Array };

/** Build off-thread. Exact duplicates retain the first sample, matching the original scan. */
export function buildComplexMapHoverIndex(candidates:readonly {value:MapValue}[]):ComplexMapHoverIndex {
  const seen=new Set<string>(),unique:{x:number;y:number;sample:number}[]=[];
  candidates.forEach(({value},sample)=>{
    if(!Number.isFinite(value.re)||!Number.isFinite(value.im))return;
    const key=`${value.re},${value.im}`;
    if(!seen.has(key)){seen.add(key);unique.push({x:value.re,y:value.im,sample});}
  });
  const count=unique.length,points=new Float64Array(count*2),bounds=new Float64Array(count*4),children=new Int32Array(count*2).fill(-1),samples=new Uint32Array(count);
  let next=0;
  const build=(items:typeof unique):number=>{
    if(!items.length)return -1;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const p of items){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    const axis=maxX-minX>=maxY-minY?'x':'y';
    items.sort((a,b)=>a[axis]-b[axis]||a.sample-b.sample);
    const middle=Math.floor(items.length/2),p=items[middle],node=next++;
    points.set([p.x,p.y],node*2);bounds.set([minX,maxX,minY,maxY],node*4);samples[node]=p.sample;
    children[node*2]=build(items.slice(0,middle));children[node*2+1]=build(items.slice(middle+1));
    return node;
  };
  build(unique);return {points,bounds,children,samples};
}

/** Exact nearest sample with stable ties. No function or algebraic-root evaluation on hover. */
export function nearestComplexMapHover(index:ComplexMapHoverIndex,target:MapValue) {
  const count=index.samples.length;
  if(!count||!Number.isFinite(target.re)||!Number.isFinite(target.im))return null;
  const lowerBound=(node:number)=>{
    if(node<0)return Infinity;
    const k=node*4;
    return Math.hypot(Math.max(index.bounds[k]-target.re,0,target.re-index.bounds[k+1]),Math.max(index.bounds[k+2]-target.im,0,target.im-index.bounds[k+3]));
  };
  const stack=[0];let sample=-1,distance=Infinity,visited=0;
  while(stack.length){
    const node=stack.pop()!;
    // Keep a rounding margin when pruning, including subnormal distances.
    if(lowerBound(node)>distance+Math.max(Number.MIN_VALUE,distance*8*Number.EPSILON))continue;
    if(++visited>count)return null;
    const d=Math.hypot(index.points[node*2]-target.re,index.points[node*2+1]-target.im),original=index.samples[node];
    if(d<distance||d===distance&&sample>=0&&original<sample){distance=d;sample=original;}
    const left=index.children[node*2],right=index.children[node*2+1];
    if(lowerBound(left)<lowerBound(right)){if(right>=0)stack.push(right);if(left>=0)stack.push(left);}
    else {if(left>=0)stack.push(left);if(right>=0)stack.push(right);}
  }
  return sample<0?null:{sample,distance,visited};
}

/** At most one preview per interval; always deliver the most recent pointer position. */
export class ComplexMapHoverScheduler {
  private pending:MapValue|null=null;
  private timer:ReturnType<typeof setTimeout>|undefined;
  private last=-Infinity;
  private deliver:(value:MapValue)=>void;
  private interval:number;
  private now:()=>number;
  constructor(deliver:(value:MapValue)=>void,interval=60,now=()=>performance.now()){this.deliver=deliver;this.interval=interval;this.now=now;}
  request(value:MapValue){
    this.pending=value;
    const remaining=this.interval-(this.now()-this.last);
    if(remaining<=0){this.flush();return;}
    if(this.timer===undefined)this.timer=setTimeout(()=>this.flush(),remaining);
  }
  private flush(){
    if(this.timer!==undefined)clearTimeout(this.timer);
    this.timer=undefined;const value=this.pending;this.pending=null;
    if(value){this.last=this.now();this.deliver(value);}
  }
  cancel(){if(this.timer!==undefined)clearTimeout(this.timer);this.timer=undefined;this.pending=null;}
}
