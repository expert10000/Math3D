(* Fixed real patches, u then v. Export only a checked mathematical AST. *)
ClearAll[u, v, encodeNode, patch];
args = Take[$ScriptCommandLine, -2];
If[!AllTrue[args, StringMatchQ[#, DigitCharacter ..] && StringLength[#] <= 2 &], Exit[2]];
{radius, tube} = FromDigits /@ args;
If[!(10 >= radius > tube >= 1), Exit[2]];
encodeNode[n_Integer] := <|"kind" -> "integer", "value" -> ToString[n, InputForm]|>;
encodeNode[q_Rational] := <|"kind" -> "rational", "numerator" -> ToString[Numerator[q], InputForm],
  "denominator" -> ToString[Denominator[q], InputForm]|>;
encodeNode[u] := <|"kind" -> "symbol", "id" -> "u"|>;
encodeNode[v] := <|"kind" -> "symbol", "id" -> "v"|>;
encodeNode[e_Plus] := <|"kind" -> "add", "args" -> (encodeNode /@ (List @@ e))|>;
encodeNode[e_Times] := <|"kind" -> "multiply", "args" -> (encodeNode /@ (List @@ e))|>;
encodeNode[e_Power] := <|"kind" -> "power", "base" -> encodeNode[e[[1]]], "exponent" -> encodeNode[e[[2]]]|>;
encodeNode[Cos[z_]] := <|"kind" -> "call", "name" -> "cos", "args" -> {encodeNode[z]}|>;
encodeNode[_] := Exit[4];

(* The canonical representatives below are exported only after checking equality
   with the actual symbolic derivatives throughout the stated chart. *)
patch[id_, position_, first_, second_] := Module[
  {tangents, cross, area, normal, metric, form, assumptions, actual, expected, verified},
  assumptions = Element[{u,v}, Reals] && If[id === "sphere", -Pi/2 < v < Pi/2, True];
  tangents = {D[position,u],D[position,v]};
  cross = Cross @@ tangents;
  area = FullSimplify[Sqrt[cross.cross], Assumptions -> assumptions];
  If[!TrueQ[FullSimplify[area > 0, Assumptions -> assumptions]], Exit[5]];
  normal = FullSimplify[cross/area, Assumptions -> assumptions];
  metric = tangents.Transpose[tangents];
  form = -Table[With[{t = tangents[[i]], z = {u,v}[[j]]}, normal.D[t,z]], {i,2}, {j,2}];
  actual = Join[Flatten[metric],Flatten[form]];
  expected = Join[first[[{1,2,2,3}]],second[[{1,2,2,3}]]];
  verified = FullSimplify[And @@ MapThread[Equal,{actual,expected}], Assumptions -> assumptions];
  If[!TrueQ[verified], Exit[6]];
  <|"id" -> id, "domain" -> If[id === "sphere","real, -pi/2 < v < pi/2","real"],
    "first" -> (encodeNode /@ first), "second" -> (encodeNode /@ second)|>
];
ring = radius + tube Cos[v];
patches = TimeConstrained[{
  patch["plane",{2 u+v,3 v,0},{4,2,10},{0,0,0}],
  patch["sphere",radius {Cos[v] Cos[u],Cos[v] Sin[u],Sin[v]},
    {radius^2 Cos[v]^2,0,radius^2},{radius Cos[v]^2,0,radius}],
  patch["cylinder",{radius Cos[u],radius Sin[u],v},{radius^2,0,1},{radius,0,0}],
  patch["saddle",{u,v,u v},{1+v^2,u v,1+u^2},{0,-1/Sqrt[1+u^2+v^2],0}],
  patch["torus",{ring Cos[u],ring Sin[u],tube Sin[v]},
    {ring^2,0,tube^2},{ring Cos[v],0,tube}]
}, 70, $Aborted];
If[!ListQ[patches],Exit[3]];
answer = <|"version" -> 1, "provider" -> "wolfram","orientation" -> "Xu-cross-Xv",
  "secondConvention" -> "-normal.dot(Xij)", "radius" -> radius, "tube" -> tube, "patches" -> patches|>;
Print["MATH3D_FORMS " <> ExportString[answer,"RawJSON","Compact" -> True]];
