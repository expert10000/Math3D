ClearAll[x,w];
spectrum = FourierTransform[Exp[-(x-1)^2/2],x,w,FourierParameters->{1,-1}];
values = Table[With[{v=N[spectrum /. w -> k]},{Re[v],Im[v]}],{k,{-1,0,1,2}}];
result = <|"version"->1,"profile"->"transform","digits"->Floor[$MachinePrecision],
  "function"->"exp(-(x-1)^2/2)","parameters"->{1,-1},"frequencies"->{-1,0,1,2},"values"->Flatten[values]|>;
Print["MATH3D_TRANSFORM " <> ExportString[result,"RawJSON","Compact" -> True]];
