(* D-33. Resolve the family directly at five exact settings.
   Extract the ordered primitive coordinates from a fixed graphics overlay. *)
grid = {1,3/2,2,3,4};
curves = {{t,Sin[a t]},{Cos[t],Sin[a t]}};
jets = {#,D[#,t]}& /@ curves;
rows = Flatten[Table[jet /. {a->setting,t->angle},
  {setting,grid},{jet,jets},{angle,{0,Pi/4,2 Pi/3}}],2];
overlay = Show[Graphics[Point[{{1,2},{2,1},{3,4},{4,3}}]],
  Graphics[{Circle[{0,0},1],Polygon[{{0,1},{-1,0},{1,0}}]}]];
geometry = Flatten[Cases[First[overlay],
  (p:(_Point|_Circle|_Polygon)) :> (List @@ p),Infinity]];
series = <|"position"->Flatten[rows[[All,1]]],"tangent"->Flatten[rows[[All,2]]],
  "geometry"->geometry|>;
wire = <|"version"->1,"fixture"->"controls/overlay","basis"->{"x","y"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_GRAPHCONTROLS " <> ExportString[wire,"RawJSON","Compact"->True]];
