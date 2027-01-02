import { useMemo } from "react";
import { rhExactReal, type Complex, type RHDomainGrid, type RHFieldSettings, type RHSample, type RHStudyResult, type RHSurfaceCamera } from "@math3d/core";
import { SavedMeshStudyView } from "../projects/SavedMeshStudyView";
import { rhComplexExponentSurface, rhDirichletSurface, rhFieldSurface, rhRealPowerSurface, rhScalarValue, rhSurfaceColors } from "./rhSurfaceMesh";

type Props = {
  grid?: RHDomainGrid;
  power?: { base: Complex; branch: number };
  dirichlet?: RHStudyResult;
  mode: RHFieldSettings["mode"];
  changeHeight?: (mode: RHFieldSettings["mode"]) => void;
  clip?: number;
  changeClip?: (value: number | undefined) => void;
  point: Complex;
  sample: RHSample | undefined;
  pick: (point: Complex) => void;
  landscape?: boolean;
  pose?: RHSurfaceCamera;
  changePose: (pose: RHSurfaceCamera) => void;
};

export function RHSurfaceView({ grid, mode, changeHeight, clip, changeClip, point, sample, pick, power, dirichlet, landscape, pose, changePose }: Props) {
  const patch = useMemo(() => grid ? rhFieldSurface(grid, mode, clip) :
    dirichlet ? rhDirichletSurface(dirichlet) :
      power ? rhComplexExponentSurface(power.base, power.branch) : rhRealPowerSurface(),
  [grid?.revision, dirichlet?.revision, mode, clip, power?.base.re, power?.base.im, power?.branch]);
  const phase = !!grid && mode === "phase";
  const colors = useMemo(() => patch ? rhSurfaceColors(patch, phase) : null, [patch, phase]);
  const scalar = rhScalarValue(sample, grid ? mode : power || dirichlet ? "modulus" : "re");
  const height = clip !== undefined && scalar !== null && Math.abs(scalar) > clip ? null : scalar;
  const title = grid ? "Complex height surface" : dirichlet ? "Dirichlet family surface" :
    power ? "Complex exponent surface" : "Real power surface";
  return <section aria-label={"Native " + title.toLowerCase()}>
    {grid && changeHeight && <label>Landscape height <select value={mode}
      onChange={event => changeHeight(event.target.value as RHFieldSettings["mode"])}>
      <option value="re">Real part</option><option value="im">Imaginary part</option>
      <option value="modulus">Modulus</option><option value="log-modulus">Log modulus</option>
      <option value="phase">Principal argument</option>
    </select></label>}
    {grid && changeClip && <label>Omit cells above |height| <select value={clip ?? ""}
      onChange={event => changeClip(event.target.value ? Number(event.target.value) : undefined)}>
      <option value="">Off</option>{[.5,2,10,50].map(limit => <option key={limit}>{limit}</option>)}
    </select></label>}
    {!patch ? <p role="status">No complete cells are available for this surface.</p> : <><p>{grid ? "Coordinates Re(s), Im(s), scalar height." : power
      ? "Coordinates Re(w), Im(w), |zʷ| at the selected base and sheet." : dirichlet
        ? "Coordinates n, σ, modulus at the displayed family values. Facets interpolate between sampled stations."
        : "Coordinates a, b, aᵇ for ⅛ ≤ a ≤ 4 and −2 ≤ b ≤ 3."}
      {" Axes are scaled for display. Click to select a source vertex."}
      {phase ? " Hue shows phase cyclically." : " Blue marks negative heights, pale marks zero and orange marks positive heights."}
      {patch.hiddenCells > 0 && " " + patch.hiddenCells + " masked cells are omitted."}</p>
    <SavedMeshStudyView mesh={patch.mesh} landscape={landscape} label={title} shaded colors={colors} cameraPose={pose} onCameraPose={changePose}
      probePosition={!dirichlet || dirichlet.dirichletFamily?.some(family => rhExactReal(family.sigma)!.value === point.im)
        ? patch.position(point, height) : undefined} onInspect={index => {
        const selected = patch.vertices[index];
        if (selected) pick(selected.coordinate);
      }} /></>}
  </section>;
}
