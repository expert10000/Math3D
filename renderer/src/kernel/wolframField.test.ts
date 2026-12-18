import {it,expect} from "vitest";
import {validateGraph2DPiecewiseDraft} from "@math3d/core";
import {fieldTransfers} from "./wolframField";
const wire={version:1,provider:"wolfram",domain:[-4,4],derivative:{coefficient:-1,power:-2,exclude:[0]},
  gradientDiagonal:[2,2,2],divergence:0,curl:[0,0,2]};
it("preserves open endpoints and exports checked vector documents",()=>{
  const d=fieldTransfers(wire);
  expect(validateGraph2DPiecewiseDraft({label:"D",pieces:d.derivative.pieces,
    style:{visible:true,lineStyle:"solid",color:"#123abc",lineWidth:2}})).toEqual([]);
  expect(d.derivative.pieces[0].domain.includeMax).toBe(false);
  expect(d.derivative.pieces[1].domain.includeMin).toBe(false);
  expect(d.curl.source.field).toMatchObject({components:[{source:"0"},{source:"0"},{source:"2"}]});
  expect(d.divergence.formula).toBe("0");
  expect(d.gradient.source.field.kind).toBe("expressions");
  for(const patch of [{curl:[0,0,-2]},{domain:[-5,4]},{derivative:{...wire.derivative,exclude:[]}}])
    expect(()=>fieldTransfers({...wire,...patch})).toThrow();
});
