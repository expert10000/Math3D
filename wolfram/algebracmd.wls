(* D-37. Compare mathematical values without relying on textual factor order. *)
grid = {-2,-1,-1/2,0,1/2,1,2};
sample[expr_] := Table[expr /. x -> t,{t,grid}];
roots[eq_] := Sort[x /. Solve[eq,x,Reals]];
series = <|"expanded"->sample[Expand[(x+1)^5]],"factored"->sample[Factor[x^4-1]],
  "roots"->Join[roots[x^2-5 x+6==0],roots[2 x==1],roots[x^2==4]],
  "realCount"->{Length[Solve[x^2+1==0,x,Reals]]}|>;
wire = <|"version"->1,"fixture"->"language/algebra","basis"->{"x"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_ALGEBRACMD " <> ExportString[wire,"RawJSON","Compact"->True]];
