(* D-35. Transform the original landmarks directly using fixed, exact inputs. *)
grid = {0,1/6,1/4,1/2,1};
maps = Table[Composition[TranslationTransform[{2,-1,3}],
  RotationTransform[f Pi,{1,2,3},{0,1,0}],
  ScalingTransform[{3/2,3/2,3/2},{1,0,0}]],{f,grid}];
landmarks[pts_] := Flatten[Table[fn /@ pts,{fn,maps}]];
series = <|"corners"->landmarks[Tuples[{{0,2},{0,4},{0,6}}]],
  "axis"->landmarks[{{0,0,0},{0,0,2}}],
  "centroid"->landmarks[{{0,0,1/2}}]|>;
wire = <|"version"->1,"fixture"->"solids/transform","basis"->{"x","y","z"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_TRANSFORMS3D " <> ExportString[wire,"RawJSON","Compact"->True]];
