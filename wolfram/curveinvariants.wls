(* Fixed analytic reference. Coordinates x,y,z in that order. Increasing real t in radians. *)
grid = {1/10000, 1/5, 1/2, 4/5, 9999/10000};
jet[p_] := Module[{v = D[p,t], a = D[p,{t,2}], j = D[p,{t,3}], c},
 c = Cross[v,a];
 FullSimplify[{Sqrt[c.c]/(v.v)^(3/2), (c.j)/(c.c)}, Element[t,Reals]]];
sample[p_] := With[{d=jet[p]}, Table[d /. t -> 2 Pi u,{u,grid}]];
right = sample[{Cos[t],Sin[t],t/2}];
left = sample[{Cos[t],Sin[t],-t/2}];
node = {t^2-1,t (t^2-1)};
cusp = {t^2,t^3};
v = D[{Cos[2 t],Sin[2 t]},t];
series = <|"circleK" -> sample[{Cos[t],Sin[t],0}][[All,1]],
 "rightK" -> right[[All,1]], "leftK" -> left[[All,1]],
 "rightTorsion" -> right[[All,2]], "leftTorsion" -> left[[All,2]],
 "cuspVelocity" -> (D[cusp,t] /. t->0),
 "nodeVisits" -> Flatten[Table[{node,D[node,t]} /. t->s,{s,{-1,1}}]],
 "doubleLength" -> {Integrate[Sqrt[v.v],{t,0,2 Pi}]}|>;
wire = <|"version"->1,"fixture"->"regular-and-singular/1","basis"->{"x","y","z"},
  "digits"->40,"grid"->N[grid,40],"series"->N[series,40]|>;
Print["MATH3D_CURVEINVARIANTS " <> ExportString[wire,"RawJSON","Compact"->True]];
