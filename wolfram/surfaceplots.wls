(* D-30. Differentiate the four fixed charts symbolically before sampling.
   Only numeric components go over the wire. No dynamic input is evaluated. *)
grid = {0,1/8,1/4,1/2,3/4,7/8,1};
charts = {
  {{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{0,2 Pi},{0,2 Pi}},
  {{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{0,2 Pi},{-5/4,5/4}},
  {{u,v,u v},{0,1},{0,1}},
  {{u,v,Sin[u] Cos[v]},{-Pi,Pi},{-Pi,Pi}}
};
coord[{lo_,hi_},s_] := lo+(hi-lo) s;
samples[{p_,ur_,vr_}] := Module[{derivatives},
  derivatives = {p,D[p,u],D[p,v],D[p,{u,2}],D[p,u,v],D[p,{v,2}]};
  Table[N[derivatives /. {u->coord[ur,1/8+t/2],v->coord[vr,t]},35],{t,grid}]
];
measure[{p_,a_,b_,aa_,ab_,bb_}] := Module[{n,unit,metric,second,shape},
  n = Cross[a,b]; unit = n/Norm[n];
  metric = {{a.a,a.b},{b.a,b.b}};
  second = {{unit.aa,unit.ab},{unit.ab,unit.bb}};
  shape = LinearSolve[metric,second];
  {p,unit,{Norm[n],Det[shape],Tr[shape]/2}}
];
rows = measure /@ Flatten[samples /@ charts,1];
series = <|"position"->Flatten[rows[[All,1]]],"normal"->Flatten[rows[[All,2]]],
  "geometry"->Flatten[rows[[All,3]]]|>;
wire = <|"version"->1,"fixture"->"charts/derivatives","basis"->{"x","y","z"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[Function[a,N[a,MachinePrecision]],series]|>;
Print["MATH3D_SURFACEPLOTS " <> ExportString[wire,"RawJSON","Compact"->True]];
