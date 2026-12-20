(* D-40. Keep the derivative captured before reassignment. *)
Clear[x,f,d];
grid = Range[-4,4]/2;
sample[expr_] := Table[expr /. x -> t, {t,grid}];
f = x^3 - 3 x + 1;
d = D[f,x];
original = sample[f];
f = x^2;
series = <|"original"->original,"snapshot"->sample[d],"redefined"->sample[f]|>;
wire = <|"version"->1,"fixture"->"symbolic/definitions","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_DEFINITIONS " <> ExportString[wire,"RawJSON","Compact"->True]];
