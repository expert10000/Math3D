(* Fixed two-qubit system. Compute the full propagator independently from exact matrices. *)
h = KroneckerProduct[PauliMatrix[1],PauliMatrix[1]];
grid = Range[0,4] Pi/8;
ops = Table[MatrixExp[-I t h],{t,grid}];
states = (# . {1,0,0,0})& /@ ops;
pack[array_] := Flatten[({Re[#],Im[#]}& /@ Flatten[array])];
series = <|"energies" -> Sort[Eigenvalues[h]],"operators" -> pack[ops],
  "amplitudes" -> pack[states],"probabilities" -> Flatten[Abs[states]^2]|>;
wire = <|"version" -> 1,"fixture" -> "XX/00","basis" -> {"00","01","10","11"},
  "digits" -> Floor[$MachinePrecision],"grid" -> N[grid],"series" -> Map[N,series]|>;
Print["MATH3D_SPECTRAL " <> ExportString[wire,"RawJSON","Compact" -> True]];
