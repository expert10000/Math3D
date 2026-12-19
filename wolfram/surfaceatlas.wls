(* D-31. Closed-form principal curvatures with the ordered parameter normal. *)
grid = {0,1/8,1/4,1/2,3/4,7/8,1};
fields[area_,k1_,k2_] := {area,k1 k2,(k1+k2)/2,k1,k2};
torus[{big_,small_},v_] := With[{d=big+small Cos[v]},
  fields[small d,-Cos[v]/d,-1/small]];
catenoid[v_] := fields[Cosh[v]^2,Sech[v]^2,-Sech[v]^2];
expected = N[Flatten[{Table[torus[radii,2 Pi t],{radii,{{3,1},{5,2},{2,1/2}}},{t,grid}],
  Table[catenoid[-5/4+5 t/2],{t,grid}]}]];
wire = <|"version"->1,"fixture"->"atlas/radii","basis"->{"x","y","z"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],
  "series"-><|"atlas"->expected,"typed"->expected|>|>;
Print["MATH3D_SURFACEATLAS " <> ExportString[wire,"RawJSON","Compact"->True]];
