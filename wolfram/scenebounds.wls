(* D-44. Axis-aligned bounds of the centered procedural boxes. *)
Clear[x, grid, regions, limits, series, wire];
grid = Range[-4,4]/2;
regions = Table[With[{c={x,1,-2}, h={1+x^2,2,3}/2},Cuboid[c-h,c+h]],{x,grid}];
limits = RegionBounds /@ regions;
series = <|"minimum"->Flatten[limits[[All,All,1]]],
 "maximum"->Flatten[limits[[All,All,2]]]|>;
wire = <|"version"->1,"fixture"->"migration/scenebounds","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_SCENEBOUNDS " <> ExportString[wire,"RawJSON","Compact"->True]];
