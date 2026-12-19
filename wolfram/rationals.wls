(* D-38. Preserve exact components before numeric export. *)
grid = Range[-4,4]/2;
qs = Table[Rational[4 t,6],{t,grid}];
series = <|"numerator"->(Numerator /@ qs), "denominator"->(Denominator /@ qs),
  "sum"->N[qs+1/6]|>;
wire = <|"version"->1,"fixture"->"symbolic/rationals","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->series|>;
Print["MATH3D_RATIONALS " <> ExportString[wire,"RawJSON","Compact"->True]];
