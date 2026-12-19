ClearAll[x,t];
mode = Exp[-t] Sin[x];
If[!TrueQ[FullSimplify[D[mode,t] == D[mode,{x,2}] && (mode /. t -> 0) == Sin[x] &&
  (mode /. x -> 0) == 0 && (mode /. x -> Pi) == 0]],Exit[3]];
times = {0,1/4,1/2,1,2};
fractions = {0,1/4,1/2,3/4,1};
result = <|"version"->1,"profile"->"heat","interval"->"0..pi","boundary"->{0,0},
  "initial"->"sin(x)","diffusivity"->1,"times"->N[times],"fractions"->N[fractions],
  "digits"->Floor[$MachinePrecision],"values"->N[Table[mode /. {x -> f Pi,t -> s},{s,times},{f,fractions}]]|>;
Print["MATH3D_HEAT " <> ExportString[result,"RawJSON","Compact" -> True]];
