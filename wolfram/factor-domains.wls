ClearAll[x];
p = x^4 - 1;
factors[list_,mod_] := Module[{rows},
  If[First[list] =!= {1,1},Exit[3]];
  rows = Flatten[Table[ConstantArray[CoefficientList[item[[1]], x], item[[2]]],{item,Rest[list]}],1];
  If[mod == 0,rows, Mod[rows,mod]]];
result = <|"variable"->"x","order"->"ascending","embedding"->"canonical prime subfield",
  "rational"->factors[FactorList[p],0],"prime"->5,"finite"->factors[FactorList[p,Modulus->5],5],
  "arithmetic"->{Mod[3+4,5],Mod[3*4,5],PowerMod[3,-1,5]}|>;
Print["MATH3D_FACTOR " <> ExportString[result,"RawJSON","Compact" -> True]];
