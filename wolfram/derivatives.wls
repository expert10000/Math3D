(* D-36. Differentiate exact expressions before replacing x. *)
grid = Range[-4,4]/2;
sample[expr_] := Table[expr /. x -> t, {t,grid}];
series = <|"sine"->sample[D[Sin[x],x]], "chain"->sample[D[Sin[x^2],x]],
  "second"->sample[D[x^4,{x,2}]], "third"->sample[D[x^5-3 x^3+x,{x,3}]],
  "product"->sample[D[x Exp[x],x]]|>;
wire = <|"version"->1,"fixture"->"symbolic/derivatives","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_DERIVATIVES " <> ExportString[wire,"RawJSON","Compact"->True]];
