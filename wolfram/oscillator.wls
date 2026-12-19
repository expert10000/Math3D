ClearAll[t,y];
solution = DSolveValue[{y''[t] == -y[t],y[0] == 1,y'[0] == 0},y[t],t];
If[!TrueQ[FullSimplify[solution == Cos[t]]],Exit[3]];
times = {0,1/4,1/2,1,2};
values = Table[{solution,D[solution,t]} /. t -> s,{s,times}];
result = <|"version"->1,"profile"->"oscillator","initial"->{1,0},"times"->N[times],
  "digits"->Floor[$MachinePrecision],"values"->N[values]|>;
Print["MATH3D_OSCILLATOR " <> ExportString[result,"RawJSON","Compact" -> True]];
