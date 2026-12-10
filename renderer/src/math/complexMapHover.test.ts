import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildComplexMapHoverIndex, nearestComplexMapHover, ComplexMapHoverScheduler } from './complexMapHover';

const brute=(points:{value:{re:number;im:number}}[],target:{re:number;im:number})=>{
  let sample=-1,distance=Infinity;
  points.forEach(({value},i)=>{const d=Math.hypot(value.re-target.re,value.im-target.im);if(d<distance){sample=i;distance=d;}});
  return sample<0?null:{sample,distance};
};
afterEach(()=>vi.useRealTimers());
describe('Indexed Complex hover',()=>{
  it('matches an independent exhaustive scan for folded, collinear and off-screen queries',()=>{
    let seed=67;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
    for(const shape of ['fold','line','random']){
      const points=Array.from({length:2000},(_,i)=>{const u=(i%50)/12-2,v=Math.floor(i/50)/10-2;return {value:shape==='fold'?{re:u*u-v*v,im:2*u*v}:shape==='line'?{re:1,im:i/100}:{re:random()*20-10,im:random()*20-10}};});
      const index=buildComplexMapHoverIndex(points);
      for(let i=0;i<100;i++){const target={re:random()*40-20,im:random()*40-20},expected=brute(points,target),actual=nearestComplexMapHover(index,target);expect(actual?.sample).toBe(expected?.sample);expect(actual?.distance).toBe(expected?.distance);}
    }
  });
  it('keeps earliest ties and collapses constant maps without losing source indices',()=>{
    const points=[{value:{re:NaN,im:0}},{value:{re:1,im:0}},{value:{re:-1,im:0}},{value:{re:1,im:-0}}];
    expect(nearestComplexMapHover(buildComplexMapHoverIndex(points),{re:0,im:0})?.sample).toBe(1);
    const constant=buildComplexMapHoverIndex(Array.from({length:40000},()=>({value:{re:0,im:0}})));
    expect(constant.samples).toHaveLength(1);expect(nearestComplexMapHover(constant,{re:100,im:20})).toMatchObject({sample:0,visited:1});
  });
  it('handles empty, invalid, subnormal and overflowing distances as the scan does',()=>{
    expect(nearestComplexMapHover(buildComplexMapHoverIndex([]),{re:0,im:0})).toBeNull();
    const points=[{value:{re:1e-200,im:0}},{value:{re:2e-200,im:0}},{value:{re:1e308,im:1e308}}],index=buildComplexMapHoverIndex(points);
    for(const target of [{re:0,im:0},{re:-1e308,im:-1e308},{re:Infinity,im:0},{re:NaN,im:0}]){
      const actual=nearestComplexMapHover(index,target),expected=brute(points,target);expect(actual?.sample).toBe(expected?.sample);expect(actual?.distance).toBe(expected?.distance);
    }
  });
  it('prunes a dense 40,000-sample plane and survives buffer transfer',()=>{
    const points=Array.from({length:40000},(_,i)=>({value:{re:i%200/50-2,im:Math.floor(i/200)/50-2}}));
    const original=buildComplexMapHoverIndex(points),index=structuredClone(original,{transfer:[original.points.buffer,original.bounds.buffer,original.children.buffer,original.samples.buffer]});
    for(const target of [{re:.513,im:.209},{re:20,im:20},{re:-20,im:1},{re:0,im:0}]){
      const found=nearestComplexMapHover(index,target)!;expect(found.sample).toBe(brute(points,target)!.sample);expect(found.visited).toBeLessThan(128);
    }
  });
});
describe('Complex hover scheduling',()=>{
  it('coalesces a burst and delivers its final position within one interval',()=>{
    vi.useFakeTimers();const deliver=vi.fn(),scheduler=new ComplexMapHoverScheduler(deliver,60,()=>Date.now());
    scheduler.request({re:0,im:0});for(let i=1;i<=100;i++)scheduler.request({re:i,im:i});
    expect(deliver).toHaveBeenCalledTimes(1);vi.advanceTimersByTime(60);expect(deliver).toHaveBeenCalledTimes(2);expect(deliver).toHaveBeenLastCalledWith({re:100,im:100});expect(vi.getTimerCount()).toBe(0);
  });
  it('drops pending previews when cancelled or disposed by the view',()=>{
    vi.useFakeTimers();const deliver=vi.fn(),scheduler=new ComplexMapHoverScheduler(deliver,60,()=>Date.now());
    scheduler.request({re:0,im:0});scheduler.request({re:1,im:1});scheduler.cancel();vi.advanceTimersByTime(100);expect(deliver).toHaveBeenCalledTimes(1);expect(vi.getTimerCount()).toBe(0);
    scheduler.request({re:2,im:2});expect(deliver).toHaveBeenLastCalledWith({re:2,im:2});
  });
});
