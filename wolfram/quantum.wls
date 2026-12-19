(* Numeric JSON only. No user expressions or dynamic evaluation. *)
q = ImportString[Last[$ScriptCommandLine],"RawJSON"];
If[!AssociationQ[q] || q["version"] =!= 1 || q["basis"] =!= {"0","1"} ||
   q["units"] =!= "dimensionless" || q["hbar"] =!= 1,Exit[3]];
m = q["matrix"]; v = q["initial"]; times = q["times"];
If[Dimensions[m] =!= {2,2,2} || Dimensions[v] =!= {2,2} ||
   !VectorQ[Flatten[{m,v}],NumberQ] || Max[Abs[Flatten[{m,v}]]] > 8 ||
   !VectorQ[times,NumberQ] || !(2 <= Length[times] <= 257) ||
   First[times] != 0 || Last[times] > 32 || Min[Differences[times]] <= 0,Exit[3]];
h = Map[Complex @@ # &,m,{2}]; psi = Map[Complex @@ # &,v];
If[!HermitianMatrixQ[h] || Abs[Norm[psi]^2-1] > 10^-12,Exit[3]];
states = Table[MatrixExp[(-I t) h].psi,{t,times}];
wire = <|"version"->1,"input"->q,"digits"->Floor[$MachinePrecision],
  "energies"->Sort[N[Eigenvalues[h]]],
  "states"->N[Map[{Re[#],Im[#]} &,states,{2}]],
  "probabilities"->N[Abs[states[[All,2]]]^2]|>;
Print["MATH3D_QUANTUM " <> ExportString[wire,"RawJSON","Compact" -> True]];
