import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { computeVolumeDerivativeFields, type VolumeDerivativeFields } from "./analysis";

export function derivativeCase(name: string): VolumeGrid {
  const dims: [number,number,number] = name === "thin" ? [1,2,4] : name === "three-samples" ? [3,5,4] : [7,6,5];
  let seed = 0x12345678;
  const samples = Array.from({length:dims[0]*dims[1]*dims[2]}, () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return (seed/2**32-.5)*8;
  });
  const scalars = name === "float32" ? new Float32Array(samples) : Float64Array.from(samples,v=>v+(name === "offset" ? 2**40 : 0));
  if (name === "missing" || name === "axis-aligned-missing") {
    scalars[0]=NaN;scalars[35]=Infinity;scalars[104]=-Infinity;scalars[209]=NaN;
  }
  if (name === "axis-aligned-zero") scalars.fill(-0);
  return {dims,scalars,origin:[10,-20,30],spacing:name === "zero-spacing" ? [1,0,2] : [-.25,1.3,2.1],
    direction: name === "axis-aligned-missing" ? undefined
      : name === "axis-aligned-zero" ? [1,0,0,0,1,0,0,0,1]
      : name === "rotation" ? [0,-1,0,1,0,0,0,0,1]
      : name === "singular" ? [1,0,0,0,0,0,0,0,1] : [1,.5,.1,0,1,.25,0,0,1]};
}

export function derivativeDigest(fields: VolumeDerivativeFields): string {
  const hash=createHash("sha256");
  for (const array of [fields.gradient,fields.gradientMagnitude,fields.hessian,fields.laplacian,fields.validMask,fields.boundaryMask])
    hash.update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
  return hash.digest("hex");
}

// Byte receipts from f62f1fede, extended with axis-aligned cases from a0519cea.
// Independent polynomial/analytic expectations live in analysis.test.ts;
// these guard summation order, masks and Float64 distinctions on noisy fields.
const baseline: Record<string,string> = {
  "float32": "8b430d0206e45fd5a2024147f78bdf582423dcf31388873cfd75c5c7b6c46df1",
  "offset": "4caeba5764089b676532e08963588f8c4848a990209346982efce46facb18a34",
  "missing": "18f6e89def0f577a7f12a6610a53d1944f1b9ca7453278ad4cf4a82e37520532",
  "rotation": "fc858281cc884427b230ace7f6b60cd948f9d9bbc2e28c832a34e4a7992b0221",
  "singular": "48dc2516b6e1fc6543feea23ef8f7719655c3aeb724bdc601d6516b60c8996c7",
  "zero-spacing": "48dc2516b6e1fc6543feea23ef8f7719655c3aeb724bdc601d6516b60c8996c7",
  "thin": "bad8328323ef0d435509c690c230c3dbf2f312dd558f843cb681f61ab35a06bf",
  "three-samples": "8c9fc96bac17c756a27b68c72281c46297f3ac8a1b70691be7b7de1da870b253",
  "axis-aligned-missing": "6f2d3b4e5fd23b0ae5b6e739cb5366588d6b5ebf8549733db5c46a89d5260d66",
  "axis-aligned-zero": "7f91ea1cd267da4afd2773fed00540a9dc4dc30a244d570ed253c79972f201b1"
};

describe("derivative kernel compatibility",()=>{
  it.each(Object.keys(baseline))("preserves all field bytes for %s",name=>{
    const grid=derivativeCase(name),source=grid.scalars.slice();
    expect(derivativeDigest(computeVolumeDerivativeFields(grid))).toBe(baseline[name]);
    expect(grid.scalars).toEqual(source);
  });
  it("does not mutate or retain reusable analytic callback arrays",()=>{
    const gradient=Object.freeze([1,2,3] as const),hessian=Object.freeze([2,4,6,1,2,3] as const);
    const fields=computeVolumeDerivativeFields(derivativeCase("rotation"),{analytic:()=>({gradient,hessian})});
    expect(fields.validMask.every(value=>value===1)).toBe(true);
    for(let i=0;i<fields.validMask.length;i++){
      expect(Array.from(fields.gradient.subarray(i*3,i*3+3))).toEqual(gradient);
      expect(Array.from(fields.hessian.subarray(i*6,i*6+6))).toEqual(hessian);
    }
  });
});
