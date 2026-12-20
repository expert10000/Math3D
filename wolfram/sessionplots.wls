(* D-41. Compare the mathematical curve, not renderer-dependent tessellation. *)
Clear[x,f,d,w];
grid = Range[-4,4]/2;
sample[expr_] := Table[expr /. x -> t, {t,grid}];
f = x^3 - 3 x + 1;
d = D[f,x];
w = d /. x -> 2;
series = <|"values"->sample[d],"slopes"->sample[D[d,x]],"boundsAndWidth"->{-3,3,w}|>;
wire = <|"version"->1,"fixture"->"symbolic/sessionplots","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_SESSIONPLOTS " <> ExportString[wire,"RawJSON","Compact"->True]];
