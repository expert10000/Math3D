import { ClosedMeshPanel } from "./ClosedMeshPanel";
import { VolumePanel, type VolumeView } from "./VolumePanel";
import { PlaneRestore } from "../graph2d/PlaneRestore";
import { PlaneHistory, type PlaneVisit } from "./PlaneHistory";
import { PlaneSweep } from "./PlaneSweep";
import { PlaneActions } from "../graph2d/PlaneActions";
import { PlaneMetrics } from "./PlaneMetrics";
import { useMemo, useState } from "react";
import {
  sectionSurface,
  measurePlane,
  obliqueSection,
  type SectionVector,
  type SliceMesh,
} from "@math3d/core";
import { ObliquePlanePlot } from "./ObliquePlanePlot";
import "./PlaneInspector.css";
export type PlaneRecipe = {
  source: string;
  normal: SectionVector;
  distance: number;
  side: number;
};
type Props = {
  commit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void;
  source?: string;
  mesh?: SliceMesh;
};
export function PlaneInspector(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="plane-study"
      onToggle={(e) => {
        if (e.currentTarget.open) toggle(true);
      }}
    >
      <summary>Arbitrary plane sections</summary>
      {open && <Study {...props} />}
    </details>
  );
}
const presets = [
  "Torus[3,1]",
  "Sphere[3]",
  "Cylinder[2]",
  "ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}]",
];
const format = (v: number | null) =>
  v === null ? "—" : Number(v.toPrecision(6)).toString();
function Study({ source, mesh, commit }: Props) {
  const [recipe, set] = useState<PlaneRecipe>({
    source: source ?? presets[0],
    normal: [1, 0, 1],
    distance: 0,
    side: 32,
  });
  const [visits, remember] = useState<PlaneVisit[]>([]);
  const [volume, showVolume] = useState<VolumeView>();
  function restore(v: PlaneVisit) {
    showVolume(undefined);
    set(v.recipe);
    select(v.active);
  }
  const [active, select] = useState(0);
  const { normal, distance, side } = recipe;
  function update(p: Partial<PlaneRecipe>) {
    if (p.source !== undefined || p.side !== undefined || p.normal)
      showVolume(undefined);
    if (p.source && p.source !== recipe.source) remember([]);
    set({ ...recipe, ...p });
    select(0);
  }
  const sampled = useMemo(() => {
    try {
      if (mesh && mesh.indices.length > 150000)
        throw Error("Interactive limit is 50,000 indexed triangles.");
      const model = mesh ? null : sectionSurface(recipe.source, side);
      const shape = mesh ?? model!;
      let limit = 0.001;
      for (let i = 0; i < shape.positions.length; i += 3)
        limit = Math.max(
          limit,
          Math.hypot(
            shape.positions[i],
            shape.positions[i + 1],
            shape.positions[i + 2],
          ),
        );
      if (!Number.isFinite(limit)) throw Error("Invalid surface coordinates");
      return { shape, limit, model };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [mesh, recipe.source, side]);
  const measured = useMemo(() => {
    if (!sampled.shape) return { error: sampled.error };
    try {
      return {
        cut: sampled.model
          ? measurePlane(sampled.model, normal, distance)
          : {
              ...obliqueSection(sampled.shape, normal, distance),
              reference: null,
            },
      };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [sampled, normal, distance]);
  const cut = measured.cut,
    limit = sampled.limit ?? 1;
  const pinned = visits[0]?.recipe;
  const overlay = useMemo(() => {
    if (!pinned || !sampled.shape) return;
    const model = mesh ?? sectionSurface(pinned.source, pinned.side);
    return obliqueSection(model, pinned.normal, pinned.distance);
  }, [mesh, pinned, sampled.shape]);
  const command =
    "M3DPlaneSection[" +
    recipe.source +
    ",{" +
    normal.join(",") +
    "}," +
    distance +
    "]";
  return (
    <section aria-label="Plane study">
      {mesh ? (
        <><p>Indexed mesh · local coordinates</p><ClosedMeshPanel mesh={mesh}/></>
      ) : source ? (
        <p>Object definition · local coordinates</p>
      ) : (
        <label>
          Surface recipe{" "}
          <select
            value={recipe.source}
            onChange={(e) => update({ source: e.target.value, distance: 0 })}
          >
            {(presets.includes(recipe.source)
              ? presets
              : [...presets, recipe.source]
            ).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      )}
      {!mesh && (
        <PlaneRestore
          source={source}
          restore={(v, history) => {
            restore(v);
            remember(history);
          }}
        />
      )}
      <div className="plane-controls">
        {normal.map((x, i) => (
          <label key={i}>
            Normal {"xyz"[i]} · {x}
            <input
              aria-label={"Normal " + "xyz"[i]}
              type="range"
              min="-1"
              max="1"
              step=".01"
              value={x}
              onChange={(e) => {
                const v: SectionVector = [...normal];
                v[i] = +e.target.value;
                update({ normal: v });
              }}
            />
          </label>
        ))}
        <label>
          Signed distance · {format(distance)}
          <input
            aria-label="Plane distance"
            type="range"
            min={-Math.ceil(limit * 1.25)}
            max={Math.ceil(limit * 1.25)}
            step={volume ? "any" : ".01"}
            value={distance}
            onChange={(e) => update({ distance: +e.target.value })}
          />
        </label>
      </div>
      <button
        type="button"
        onClick={() => update({ normal: [0, 0, 1], distance: 0 })}
      >
        Equator
      </button>{" "}
      <button
        type="button"
        onClick={() => update({ normal: [1, 0, 0], distance: 0 })}
      >
        Vertical cut
      </button>
      {!mesh && (
        <>
          <label>
            {" "}
            Grid{" "}
            <select
              aria-label="Grid"
              value={side}
              onChange={(e) => update({ side: +e.target.value })}
            >
              {[16, 32, 64].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <p>
            <code>{command}</code>
            {side !== 32 && " · command uses grid 32"}
          </p>
        </>
      )}
      {cut && sampled.shape ? (
        <>
          {overlay && (
            <p>
              Dashed · latest pin in space
              {cut.area !== null && overlay.area !== null
                ? " · area change " + format(cut.area - overlay.area)
                : " · area comparison unavailable"}
            </p>
          )}
          <ObliquePlanePlot
            overlay={overlay}
            move={(distance) => update({ distance })}
            mesh={sampled.shape}
            cut={cut}
            limit={limit}
            active={active}
            select={select}
          />
          <p role="status">
            {cut.status} · {cut.contours.length} contours · area{" "}
            {format(cut.area)} · length {format(cut.length)}
          </p>
          <PlaneHistory
            visits={visits}
            pin={() =>
              remember((old) =>
                [
                  { recipe, active },
                  ...old.filter(
                    (v) =>
                      JSON.stringify(v) !== JSON.stringify({ recipe, active }),
                  ),
                ].slice(0, 8),
              )
            }
            restore={restore}
            remove={(i) => remember((old) => old.filter((_, k) => k !== i))}
            cut={cut}
          />
          <PlaneActions
            visits={visits}
            key={JSON.stringify([recipe, active])}
            recipe={mesh ? undefined : recipe}
            cut={cut}
            active={active}
            commit={commit}
          />
          {sampled.model &&
            (sampled.model.radius !== null || sampled.model.major !== null) && (
              <VolumePanel
                key={JSON.stringify([recipe.source, side, normal])}
                recipe={recipe}
                view={volume}
                lockedSource={source}
                commit={commit}
                apply={(v) => {
                  const { source, normal, grid, rows } = v.report;
                  if (source !== recipe.source) remember([]);
                  showVolume(v);
                  set({
                    source,
                    normal,
                    side: grid,
                    distance: rows[v.index].distance,
                  });
                  select(0);
                }}
              />
            )}
          <PlaneSweep
            key={JSON.stringify([normal, recipe.source, side])}
            shape={sampled.shape}
            limit={limit}
            normal={normal}
            jump={(distance) => update({ distance })}
          />
          <PlaneMetrics cut={cut} active={active} select={select} />
        </>
      ) : (
        <p role="alert">{measured.error}</p>
      )}
    </section>
  );
}
