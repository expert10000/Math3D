(* D-32. Symbolic coordinate derivatives with respect to the original
   parameter, before substitution. No user-supplied expressions. *)
grid = Range[0,8]/8;
curves = {{{t,Sin[t]},0,2 Pi},{{t,Cos[t]},0,2 Pi},
          {{Cos[t],Sin[2 t]},0,2 Pi},{{t,Log[t]-t^2},1,3}};
samples[{p_,lo_,hi_}] := With[{jet={p,D[p,t]}},
  Table[jet /. t -> lo+(hi-lo) u,{u,grid}]];
rows = Flatten[samples /@ curves,1];
series = <|"position"->Flatten[rows[[All,1]]],"tangent"->Flatten[rows[[All,2]]]|>;
wire = <|"version"->1,"fixture"->"curves/derivatives","basis"->{"x","y"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_GRAPHPLOTS " <> ExportString[wire,"RawJSON","Compact"->True]];
