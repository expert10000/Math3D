import type { VolumeDataset } from "../scene/datasets";
import { compileExpression } from "../math/expression";
import { buildVolumeGridFromPreset, VOLUME_PRESETS, type VolumePresetId } from "../scene/volume/volumePresets";
import { samplingFromBounds, type VolumeSampling } from "../scene/volume/volumeSampling";
import type { VolumeObject, VolumeSpatialMetadata } from "./contracts";
import type { VolumeWorkspaceDocument, VolumeWorkspaceViewState } from "./persistence";
import { adaptDenseGridVolume } from "./infrastructure";
import { selectScientificVolumeComponent } from "./scientificIO";

/** Sampling.extents are half spans; cell origins are sample centers. */
export const samplingFromVolumeSpatial = (spatial: VolumeSpatialMetadata): VolumeSampling => {
  const span = spatial.dimensions.map((n, axis) => spatial.spacing[axis] * Math.max(1, n - (spatial.centering === "point" ? 1 : 0)));
  const min = spatial.origin.map((v, axis) => v - (spatial.centering === "cell" ? spatial.spacing[axis]/2 : 0)) as [number,number,number];
  const max = min.map((v, axis) => v + span[axis]) as [number,number,number];
  return samplingFromBounds({min,max}, [...spatial.dimensions]);
};

const sourceKey = (volume: VolumeObject) => `${volume.identity.volumeId}:${volume.provenance.definitionFingerprint}:${volume.provenance.sampledGridFingerprint}`;
const datasetBytes = (dataset: VolumeDataset) => dataset.grid.scalars.byteLength + (dataset.canonicalValues?.byteLength ?? 0) + (dataset.scientific?.sourceValues?.byteLength ?? 0);

/** Bounded session-only snapshots; dense bytes never enter workspace JSON. */
export class VolumeWorkspaceSourceCache {
  private readonly entries = new Map<string, {dataset: VolumeDataset; artifacts: Map<string,string>}>();
  private bytes = 0;
  private readonly maximumBytes: number;
  constructor(maximumBytes = 256 * 1024 * 1024) { this.maximumBytes = maximumBytes; }
  remember(document: VolumeWorkspaceDocument, dataset: VolumeDataset): void {
    if (["analytic-preset", "custom-field"].includes(document.sourceRecipe.kind)) return;
    const key = sourceKey(document.volume);
    if (this.entries.has(key)) return;
    const size = datasetBytes(dataset);
    if (size > this.maximumBytes) return;
    while (this.entries.size && (this.bytes + size > this.maximumBytes || this.entries.size >= 32)) {
      const oldest = this.entries.keys().next().value!;
      this.bytes -= datasetBytes(this.entries.get(oldest)!.dataset); this.entries.delete(oldest);
    }
    const snapshot: VolumeDataset = {...dataset, canonicalValues:dataset.canonicalValues?.slice(), grid:{...dataset.grid, dims:[...dataset.grid.dims],
      origin:dataset.grid.origin ? [...dataset.grid.origin] : undefined, spacing:dataset.grid.spacing ? [...dataset.grid.spacing] : undefined,
      direction:dataset.grid.direction ? [...dataset.grid.direction] : undefined, scalars:dataset.grid.scalars.slice()},
      scientific:dataset.scientific ? {...dataset.scientific, sourceValues:dataset.scientific.sourceValues?.slice(),
        metadata:dataset.scientific.metadata ? structuredClone(dataset.scientific.metadata) : undefined} : undefined};
    this.entries.set(key, {dataset:snapshot, artifacts:new Map(document.artifacts.filter(a => a.role === "source-grid").map(a => [a.id,a.contentHash]))});
    this.bytes += size;
  }
  resolve(document: VolumeWorkspaceDocument, active?: {volume:VolumeObject; dataset:VolumeDataset}): VolumeDataset | null {
    if (active && sourceKey(active.volume) === sourceKey(document.volume)) return active.dataset;
    const cached = this.entries.get(sourceKey(document.volume))?.dataset;
    if (cached) return cached;
    // A different component of the loaded original is sufficient even after a
    // large session snapshot was evicted. Qualify samples AND spatial metadata.
    const recipe = document.sourceRecipe, source = active?.dataset.scientific;
    if (recipe.kind !== "dense-grid" || recipe.selectedComponent == null || !active || !source ||
        recipe.importRef !== `content:${source.externalReference.contentHash}`) return null;
    try {
      const dataset = selectScientificVolumeComponent(active.dataset,recipe.selectedComponent);
      const qualified = adaptDenseGridVolume({id:document.volume.identity.volumeId,label:document.volume.identity.label,
        sourceLabel:recipe.sourceLabel,importRef:recipe.importRef,dataset,grid:dataset.grid,tracker:new Map(),
        positionUnits:source.positionUnits,valueUnits:source.valueUnits,coordinateSystem:source.metadata?.coordinateSystem,missingValuePolicy:"nan"});
      if (qualified.provenance.definitionFingerprint !== document.volume.provenance.definitionFingerprint ||
          qualified.provenance.sampledGridFingerprint !== document.volume.provenance.sampledGridFingerprint) return null;
      return dataset;
    } catch { return null; }
  }
  hasArtifact(id: string, contentHash?: string): boolean {
    return [...this.entries.values()].some(entry => entry.artifacts.has(id) && (contentHash == null || entry.artifacts.get(id) === contentHash));
  }
}

const validateView = (view: VolumeWorkspaceViewState): void => {
  const tuple = (value: unknown, n: number) => Array.isArray(value) && value.length === n && value.every(v => typeof v === "number" && Number.isFinite(v));
  if (!view || !["quad","slices","3d","xy","xz","yz"].includes(view.layout) ||
      !["slices","3d"].includes(view.viewMode) || !["slice","isosurface","mip","minip","average","dvr"].includes(view.renderMode) ||
      !["interactive","balanced","full"].includes(view.renderQuality) || !["nearest","linear"].includes(view.textureSampling) ||
      !tuple(view.renderWindow,2) || !Number.isFinite(view.isoValue) ||
      !view.paneIndices || ![view.paneIndices.x,view.paneIndices.y,view.paneIndices.z].every(v => Number.isSafeInteger(v) && v >= 0) ||
      (view.crosshair !== null && !tuple(view.crosshair,3)) ||
      (view.camera !== null && (!view.camera || !tuple(view.camera.position,3) || !tuple(view.camera.target,3) || !tuple(view.camera.up,3))) ||
      (view.crop !== null && (!view.crop || !tuple(view.crop.min,3) || !tuple(view.crop.max,3) || view.crop.max.some((v,i) => v < view.crop!.min[i]))))
    throw new Error("Saved Volume view is invalid; the current workspace was preserved.");
  const transfer = view.transferFunction;
  if (!transfer || typeof transfer.id !== "string" || typeof transfer.label !== "string" ||
      !Array.isArray(transfer.colorPoints) || !Array.isArray(transfer.opacityPoints) ||
      !transfer.colorPoints.length || !transfer.opacityPoints.length ||
      !transfer.colorPoints.every(p => p && Number.isFinite(p.value) && tuple(p.color,3)) ||
      !transfer.opacityPoints.every(p => p && Number.isFinite(p.value) && Number.isFinite(p.opacity)))
    throw new Error("Saved Volume transfer function is invalid; the current workspace was preserved.");
};

/** Validate/materialize the target before any viewer or history state is changed. */
export const prepareVolumeWorkspaceSource = (document: VolumeWorkspaceDocument, cache: VolumeWorkspaceSourceCache,
  active?: {volume:VolumeObject; dataset:VolumeDataset}) => {
  validateView(document.view);
  const recipe = document.sourceRecipe;
  const sampling = samplingFromVolumeSpatial(document.volume.spatial);
  if (recipe.kind !== "analytic-preset" && recipe.kind !== "custom-field") {
    const dataset = cache.resolve(document, active);
    if (!dataset) throw new Error("Saved Volume payload is unavailable. Reimport the original source and restore again; the current workspace was preserved.");
    return {sampling, dataset:{...dataset,sourceRepresentation:document.volume.representation}, recipe};
  }
  const spatial = document.volume.spatial;
  const identity = [1,0,0,0,1,0,0,0,1];
  if (spatial.spacing.some(v => v <= 0) || spatial.direction.some((v,i) => v !== identity[i]))
    throw new Error("This procedural Volume transform cannot be restored by the analytic editor.");
  let fn: ((x:number,y:number,z:number) => number) | undefined;
  if (recipe.kind === "custom-field") {
    const expression = recipe.expression.replace(/^\s*F\s*=\s*/i, "");
    const compiled = compileExpression(expression, ["x","y","z",...Object.keys(recipe.parameters)]);
    if (!compiled.fn) throw new Error(compiled.error?.message ?? "Saved Volume expression is invalid.");
    fn = (x,y,z) => compiled.fn!({...recipe.parameters,x,y,z});
  } else if (!VOLUME_PRESETS.some(p => p.id === recipe.presetId)) throw new Error("Saved Volume preset is unavailable.");
  // Materialization also validates the sampling recipe before React applies state.
  const grid = buildVolumeGridFromPreset(recipe.kind === "custom-field" ? "custom" : recipe.presetId as VolumePresetId,
    {dims:sampling.dims, bounds:{min:sampling.center.map((v,i)=>v-sampling.extents[i]) as [number,number,number],
      max:sampling.center.map((v,i)=>v+sampling.extents[i]) as [number,number,number]}, params:recipe.parameters,
      centering:spatial.centering, customFn:fn});
  return {sampling, dataset:{kind:"volume" as const,grid}, recipe};
};
