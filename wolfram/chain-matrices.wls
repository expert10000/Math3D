d1 = {{-1,1,0,0},{1,-1,0,0}};
d2 = {{1,-1},{1,-1},{1,-1},{-1,1}};
If[d1.d2 =!= ConstantArray[0,{2,2}], Exit[3]];
{r1,r2} = MatrixRank /@ {d1,d2};
result = <|"coefficients" -> "Q", "orientation" -> "columns:signed-boundary",
  "vertices" -> {"o","p"}, "edges" -> {"a0","a1","b","diagonal"}, "faces" -> {"lower","upper"},
  "d1" -> d1, "d2" -> d2, "ranks" -> {r1,r2}, "betti" -> {2-r1,4-r1-r2,2-r2}|>;
Print["MATH3D_CHAIN " <> ExportString[result,"RawJSON","Compact" -> True]];
