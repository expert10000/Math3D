(* D-45. Algebra Journey derivative, real roots, curve and reported coefficients. *)
Clear[x, f, d, grid, sample, series, wire];
grid = Range[-4,4]/2;
f = x^3 - 3 x + 1;
d = D[f,x];
sample[expr_] := Table[expr /. x -> t, {t,grid}];
series = <|"values"->sample[d],"slopes"->sample[D[d,x]],
 "roots"->Sort[x /. Solve[d==0,x,Reals]],"coefficients"->CoefficientList[d,x]|>;
wire = <|"version"->1,"fixture"->"migration/journeyroots","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_JOURNEYROOTS " <> ExportString[wire,"RawJSON","Compact"->True]];
