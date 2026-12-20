(* D-42. Independent region measurements for the nine committed boxes. *)
Clear[x, dims, grid, regions, series, wire];
grid = Range[-4,4]/2;
dims = Table[{1+2 x^2, 2, 3}, {x,grid}];
regions = Cuboid[{0,0,0},#]& /@ dims;
series = <|"volume"->(Volume /@ regions),"area"->(SurfaceArea /@ regions),
  "diagonal"->(Norm /@ dims)|>;
wire = <|"version"->1,"fixture"->"program/boxmetrics","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_BOXMETRICS " <> ExportString[wire,"RawJSON","Compact"->True]];
