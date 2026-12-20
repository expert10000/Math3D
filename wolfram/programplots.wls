(* D-43. Use the same derivative for tangent lines and the final box dimension. *)
Clear[x, f, d, grid, sample, series, wire];
grid = Range[-4,4]/2;
f = x^4/4 - x^2 + 5 x;
d = D[f,x];
sample[expr_] := Table[expr /. x -> t, {t,grid}];
series = <|"ordinates"->sample[d],"slopes"->sample[D[d,x]],
 "intercepts"->sample[d-x D[d,x]],"dimensions"->{d /. x->2,2,3}|>;
wire = <|"version"->1,"fixture"->"program/programplots","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_PROGRAMPLOTS " <> ExportString[wire,"RawJSON","Compact"->True]];
