ClearAll[x,y];
minimum = Minimize[{(x-3)^2+2 (y+1)^2,0 <= x <= 2 && -2 <= y <= 2},{x,y},Reals];
result = <|"version"->1,"profile"->"optimum","digits"->Floor[$MachinePrecision],
  "objective"->"(x-3)^2+2*(y+1)^2","lower"->{0,-2},"upper"->{2,2},
  "values"->N[Append[{x,y}/.Last[minimum],First[minimum]]]|>;
Print["MATH3D_OPTIMUM " <> ExportString[result,"RawJSON","Compact" -> True]];
