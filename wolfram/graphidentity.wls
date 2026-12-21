(* D-46. Independent midpoint and half-distance for nine 3D line segments. *)
Clear[x, grid, pairs, mid, series, wire];
grid = Range[-4,4]/2;
pairs = Table[{{x,1,0},{2,x^2,4}}, {x,grid}];
mid = Mean /@ pairs;
series = <|"midpoints" -> Flatten[mid],
  "distances" -> ((EuclideanDistance @@ #)/2 & /@ pairs)|>;
wire = <|"version"->1,"fixture"->"construction/graphidentity","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_GRAPHIDENTITY " <> ExportString[wire,"RawJSON","Compact"->True]];
