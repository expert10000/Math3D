(* Standalone exact reference operation. No notebook, project text or third-party resource is evaluated. *)
ClearAll[u, v];

args = Rest[$ScriptCommandLine];
If[Length[args] =!= 3 || !AllTrue[args, StringMatchQ[#, DigitCharacter ..] && StringLength[#] <= 3 &], Exit[2]];
{major, minor, ringCount} = FromDigits /@ args;
If[!(10 >= major > minor >= 1 && ringCount == 24), Exit[2]];

format[value_] := <|"inputForm" -> ToString[value, InputForm], "latex" -> ToString[TeXForm[value]]|>;

answer = TimeConstrained[Module[
  {point, derivatives, assumptions, metric, normal, second, shape, gaussian, mean, areaDensity, area, total, outer, inner, cosV},
  assumptions = Element[{u, v}, Reals];
  point = {(major + minor Cos[v]) Cos[u], (major + minor Cos[v]) Sin[u], minor Sin[v]};
  derivatives = {D[point, u], D[point, v]};
  metric = FullSimplify[derivatives.Transpose[derivatives], Assumptions -> assumptions];
  normal = FullSimplify[Normalize[Cross @@ derivatives], Assumptions -> assumptions];
  (* Match Math3D's outward-convex-positive convention. *)
  second = FullSimplify[-Table[With[{derivative = derivatives[[i]], variable = {u, v}[[j]]},
    normal.D[derivative, variable]], {i, 2}, {j, 2}], Assumptions -> assumptions];
  shape = Simplify[Inverse[metric].second, Assumptions -> assumptions];
  (* Keep the expression defined on the parabolic rings, where Cos[v] is zero. *)
  gaussian = Together[FullSimplify[Det[shape], Assumptions -> assumptions] /.
    {Cos[v] -> cosV, Sec[v] -> 1/cosV}] /. cosV -> Cos[v];
  mean = FullSimplify[Tr[shape]/2, Assumptions -> assumptions];
  areaDensity = FullSimplify[Sqrt[Det[metric]], Assumptions -> assumptions];
  area = Integrate[areaDensity, {u, 0, 2 Pi}, {v, 0, 2 Pi}];
  total = Integrate[FullSimplify[gaussian areaDensity, Assumptions -> assumptions], {u, 0, 2 Pi}, {v, 0, 2 Pi}];
  If[!FreeQ[{metric, second, gaussian, mean, area, total}, _Integrate | Indeterminate], Return[$Failed]];
  outer = gaussian /. v -> 0;
  inner = gaussian /. v -> Pi;
  <|"schemaVersion" -> 2, "operation" -> "surface.differential-geometry.exact",
    "provider" -> "wolfram", "version" -> First[StringCases[$Version, RegularExpression["[0-9]+\\.[0-9]+(?:\\.[0-9]+){0,2}"], 1]],
    "input" -> <|"major" -> major, "minor" -> minor, "sampleCount" -> ringCount|>,
    "formulas" -> <|"firstForm" -> format[metric], "secondForm" -> format[second],
      "gaussian" -> format[gaussian], "mean" -> format[mean], "area" -> format[area]|>,
    "checks" -> <|"outer" -> format[outer], "inner" -> format[inner], "total" -> format[total]|>,
    "measurements" -> <|"outer" -> N[outer], "inner" -> N[inner], "total" -> N[total], "area" -> N[area]|>,
    "samples" -> <|"gaussian" -> Table[N[gaussian /. v -> 2 Pi ring/ringCount], {ring, 0, ringCount - 1}],
      "mean" -> Table[N[mean /. v -> 2 Pi ring/ringCount], {ring, 0, ringCount - 1}]|>|>
], 25, $Aborted];

If[!AssociationQ[answer], Exit[3]];
Print["MATH3D_WOLFRAM_TORUS " <> ExportString[answer, "RawJSON", "Compact" -> True]];
