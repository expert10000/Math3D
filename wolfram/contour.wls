ClearAll[t];
integral[s_] := With[{z=Exp[I s t]},Integrate[D[z,t]/z,{t,0,2 Pi}]];
values = Table[With[{v=integral[s]},{Re[v],Im[v]}],{s,{1,-1}}];
result = <|"version"->1,"profile"->"contour","digits"->Floor[$MachinePrecision],
  "path"->"unit circle","function"->"1/z","orientation"->{1,-1},"values"->N[Flatten[values]]|>;
Print["MATH3D_CONTOUR " <> ExportString[result,"RawJSON","Compact" -> True]];
