import type {LabInput} from "./kernelLab";

export const engineExamples=[
  {method:"differentiate",text:"x^3-3*x+1",domain:"real",expected:["-3","0","3"],algorithm:"Differentiate coefficients"},
  {method:"integrate",text:"3*x^2",domain:"real",expected:["0","0","0","1"],algorithm:"Polynomial primitive with zero constant"},
  {method:"determinant",text:"1 2; 3 4",domain:"real",expected:"-2",algorithm:"Exact determinant over Q"},
] as const satisfies readonly (LabInput & {expected:string|readonly string[];algorithm:string})[];
export function matchesExample(index:number,value:unknown){
  return !!engineExamples[index]&&JSON.stringify(engineExamples[index].expected)===JSON.stringify(value);
}
