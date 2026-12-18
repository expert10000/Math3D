ClearAll[t,y,x];
m = {{3,0},{0,2},{0,0}};
solution = DSolveValue[{y'[t] == y[t], y[0] == 1},y[t],t];
If[!TrueQ[FullSimplify[(solution /. t -> Log[2]) == 2]],Exit[3]];
minimum = Minimize[{(x-3)^2,0 <= x <= 2},x,Reals];
result = <|"version"->1, "singular"->N[SingularValueList[m]], "rank"->MatrixRank[m],
  "event"->N[Log[2]], "point"->(x /. Last[minimum]), "value"->First[minimum]|>;
Print["MATH3D_NUMERIC " <> ExportString[result,"RawJSON","Compact" -> True]];
