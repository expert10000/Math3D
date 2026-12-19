import {runNativeCommand} from "./nativeCommands";
import type {BellSettings} from "./bellCorrelations";

export const bellExamples=[
  "2*Sqrt[Total[Eigenvalues[Transpose[t] . t, 2]]]",
  "Tr[rho . KroneckerProduct[PauliMatrix[1], PauliMatrix[2]]]",
  "a . t . b + a . t . bp + ap . t . b - ap . t . bp",
  "M3DCorrelationTensor[rho]",
  "M3DCorrelation[rho, {1, 0, 0}, {Cos[Pi/4], 0, Sin[Pi/4]}]",
  "M3DCHSH[rho, a, ap, b, bp]",
  "M3DCHSHMaximum[rho]",
  "M3DConcurrence[rho]",
  "Tr[rho . KroneckerProduct[(PauliMatrix[1] + PauliMatrix[3])/Sqrt[2], PauliMatrix[2]]]"
] as const;

export function runBellCommand(source:string,input:unknown,settings:BellSettings){
  return runNativeCommand(source,{pair:input,settings});
}
