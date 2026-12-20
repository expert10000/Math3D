(* D-39. Transform first, then evaluate on both sides of zero. *)
grid = Range[-4,4]/2;
sample[expr_] := Table[expr /. x -> t, {t,grid}];
series = <|"factor"->sample[Factor[3/2 (x-1)^2 (x+2)]],
  "identity"->sample[Simplify[Sin[x]^2+Cos[x]^2]],
  "absolute"->sample[Simplify[Sqrt[x^2],Element[x,Reals]]]|>;
wire = <|"version"->1,"fixture"->"symbolic/reductions","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_REDUCTIONS " <> ExportString[wire,"RawJSON","Compact"->True]];
