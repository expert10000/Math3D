import { createAtlasReference, createAtlasSurfaceDocument } from "@math3d/core";
import { runNativeGeometryStudy } from "../../src/surfaceAnalysis/nativeGeometryStudy";
import { startNativeGeometryQualification } from "../../src/surfaceAnalysis/nativeGeometryQualificationJob";

const button = document.querySelector("button")!;
const output = document.querySelector("pre")!;
button.addEventListener("click", async () => {
  const source = createAtlasSurfaceDocument(createAtlasReference("torus"));
  const span = 2 * Math.PI;
  const study = runNativeGeometryStudy(source, {
    geodesic: { initial: [span * 40 / 100, span * 50 / 100], velocity: [span * 8 / 100, span * 3 / 100], duration: 1 },
  });
  const result = await startNativeGeometryQualification(study, undefined, undefined, phase => { output.dataset.phase = phase; }).result;
  output.textContent = JSON.stringify(result);
});
