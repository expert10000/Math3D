// These are profile examples, independent of the immutable WL001–089 catalog.
export const extendedFixtures = [
  ["WL090", "Tr[PauliMatrix[2] . ConjugateTranspose[PauliMatrix[2]]]", "2"],
  ["WL091", "Det[{{2,1},{1,2}}]", "3"],
  ["WL092", "M3DDensityMatrix[{1,0}]", "Projector onto |0>"],
  ["WL093", "Eigensystem[{{2,1},{1,2}}]", "Eigenvalues 3 and 1"],
  ["WL094", "GCD[84,30]", "6"],
  ["WL095", "M3DGaussianCurvature[Plot3D[x*y,{x,0,1},{y,0,1}],{0,0}]", "−1"],
  ["WL096", "M3DBettiNumbers[{{0,1,2},{0,1,3},{0,2,3},{1,2,3}}]", "[1,0,1]"],
  ["WL097", "M3DTorusSweep[1,4,1,7]", "First row masked, third area 8π²"],
  ["WL098", "Laplacian[x^2+y^2+z^2,{x,y,z}]", "6"],
  ["WL099", "D[x^2,x]", "2 x, identical after isolated replay"],
] as const;
