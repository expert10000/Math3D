import type { Graph2DDocument } from "@math3d/core";
import type { TubeMetric, TubeSeries, TubeLink } from "../graph2d/tubeComparison";
import type { ReactElement } from "react";
import type { ViewerPlan } from "../geometry/viewerPattern";
import type { StudyPath } from "./StudyStrip";
import type { ViewportOperationPanel } from "../components/GeometryViewportOperationPanel";
import type { measureBody } from "../geometry/viewerMeasurements";
import type { computeVertexNormals } from "../mesh/meshOps";

interface StudyController<T> {
  result:
    | (ViewerPlan & {
        pair?: [TubeSeries, TubeSeries];
        formula: string;
        guides: { lines: { x: number; y: number; z: number }[][]; color: number; widthPixels: number }[];
      })
    | { error: string }
    | null;
  pick?: (info: { meshKey?: string; faceIndex?: number }) => void;
  path: StudyPath | null;
  project: { bank: unknown[]; outputs: unknown[] };
  replacementForMesh(id:string):string|undefined;
  connectionForMesh(id:string):{route?:import("./flowAnalysis").RouteInfo; portError?:string};
  moved<M>(object: M): M;
  choose(id?: string): void;
  restore(value: unknown): void;
  commit(objects: T[]): T[] | null;
  preview<M extends { id?: string }>(meshes: M[]): M[];
}
export const studyChoices: readonly {
  id: string; title: string; category: string; description: string; stages: string[];
}[];
export function useViewer<T extends { id: string }>(
  mode: string | null,
  edge: number,
  prepare: typeof computeVertexNormals,
  measure: typeof measureBody,
  objects: T[],
  locked: ReadonlySet<string>,
  dependencies: () => readonly unknown[],
  sources: readonly {
    id: string;
    label: string;
    local: () => { positions: ArrayLike<number>; indices?: ArrayLike<number> | null };
    movedWorld: (delta: number[]) => { positions: ArrayLike<number>; indices?: ArrayLike<number> | null };
    world: () => { positions: ArrayLike<number>; indices?: ArrayLike<number> | null };
  }[],
): StudyController<T>;
type BarProps<T> = { api: StudyController<T>; apply: () => void };
export function Bar<T>(props: BarProps<T>): ReactElement | null;
export function Panel<T>(
  props: BarProps<T> & {
    graph: Graph2DDocument;
    locate(link: TubeLink, station: number): void;
    plot: (pair: [TubeSeries, TubeSeries], metric: TubeMetric, previous?: TubeLink) => TubeLink;
    Host: typeof ViewportOperationPanel;
    fit: () => void;
    close: () => void;
  },
): ReactElement;

export function TubeGraph<T>(props: {
  api: StudyController<T>;
  graph: Graph2DDocument;
  select(id: string, index: number): void;
  open(): void;
}): ReactElement | null;
