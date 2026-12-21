(* D-47. Three edits and two independent stack restores for each box. *)
Clear[x, w, grid, timeline, widths, series, wire];
grid = Range[-4,4]/2;
timeline[x_] := With[{states={4,5+x^2,6}},Join[states,Reverse[Most[states]]]];
widths = Flatten[timeline /@ grid];
series = <|"widths"->widths,"volumes"->Table[Volume[Cuboid[{0,0,0},{w,2,3}]],{w,widths}]|>;
wire = <|"version"->1,"fixture"->"construction/editreplay","basis"->{"x"},
 "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_EDITREPLAY " <> ExportString[wire,"RawJSON","Compact"->True]];
