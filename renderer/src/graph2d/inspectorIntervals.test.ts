import {expect, it} from "vitest";
import {commitBounds,dragBounds} from "./inspectorIntervals";
it("GC-14 previews without jobs and commits one reversible clipped interval on release",()=>{
  const domain={min:0,max:2,includeMin:true,includeMax:true};
  const first={mode:"region",objectId:"f",secondObjectId:"g",interval:{min:0,max:1}} as const;
  const history=commitBounds([],first);
  for(let i=0;i<100;i++)dragBounds(-2,i/30,domain);
  expect(history).toHaveLength(1);
  const interval=dragBounds(4,-2,domain)!;
  expect(interval).toEqual({min:0,max:2});
  const after=commitBounds(history,{...first,interval});
  expect(commitBounds(after,{...first,interval})).toBe(after);
  expect(after.slice(0,-1)).toEqual(history);
  expect(dragBounds(1,1,domain)).toBeNull();
  expect(dragBounds(3,4,domain)).toBeNull();
});
