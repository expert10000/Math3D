(* D-37. Compare both the zero-constant primitive and oriented integrals. *)
grid = Range[-4,4]/2;
poly = x^2-3 x+1;
sample[expr_] := Table[expr /. x -> t, {t,grid}];
series = <|"expanded"->sample[Expand[(x+1)^3 (x-2)]],
  "primitive"->sample[Integrate[poly,x]],
  "definite"->Table[Integrate[poly,{x,1,t}],{t,grid}]|>;
wire = <|"version"->1,"fixture"->"symbolic/polynomials","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_POLYNOMIALS " <> ExportString[wire,"RawJSON","Compact"->True]];
