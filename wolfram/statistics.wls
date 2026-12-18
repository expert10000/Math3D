seed=17;
samples=Rest[NestList[Mod[37 #+11,101]&,seed,16]];
result = <|"version"->1,"profile"->"statistics","digits"->Floor[$MachinePrecision],
  "seed"->seed,"recurrence"->"(37s+11) mod 101","samples"->samples,"ddof"->1,
  "values"->N[{Mean[samples],Variance[samples],Median[samples]}]|>;
Print["MATH3D_STATISTICS " <> ExportString[result,"RawJSON","Compact" -> True]];
