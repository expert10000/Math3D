(* D-34. Use solid regions for the volume enclosed by the drawn surfaces. *)
grid = {1/2,1,3/2,2};
regions = Flatten[Table[{
  Ball[{1,2,3},r],Cuboid[{0,0,0},{r,2,3}],
  Cylinder[{{1,0,0},{4,4,0}},r],Cone[{{0,0,1},{0,3,5}},r]
},{r,grid}],1];
series = <|"volume"->(Volume /@ regions),"area"->(SurfaceArea /@ regions),
  "centroid"->Flatten[RegionCentroid /@ regions]|>;
wire = <|"version"->1,"fixture"->"solids/regions","basis"->{"x","y","z"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_SOLIDS3D " <> ExportString[wire,"RawJSON","Compact"->True]];
