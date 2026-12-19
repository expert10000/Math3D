(* D-36. Only fixed reference expressions are evaluated. *)
grid = {-2,-1,-1/2,0,1/2,1,2};
sample[expr_] := Table[expr /. x -> t,{t,grid}];
a = 3;
f[x_] := a x^2 + Sin[x];
first = sample[D[f[x],x]];
second = sample[D[f[x],{x,2}]];
a = 5;
series = <|"first"->first,"second"->second,
  "identity"->sample[Simplify[Sin[x]^2+Cos[x]^2]],
  "replacement"->sample[x^3-2 x],"rebound"->sample[D[f[x],x]]|>;
wire = <|"version"->1,"fixture"->"language/calculus","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_CALCULUSCMD " <> ExportString[wire,"RawJSON","Compact"->True]];
