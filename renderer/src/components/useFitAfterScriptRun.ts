import { useEffect, useRef, type RefObject } from "react";
import type { CameraSyncState, CameraFitCommand } from "./SurfaceViewer";
import type { Point3 } from "../geometry/types";
import { constructionOutsideView, fitConstructionPoints } from "../geometry/sceneRunFit";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";

export function useFitAfterScriptRun(host: RefObject<HTMLElement | null>, view: CameraSyncState | null, points: readonly Point3[], onFit: (fit: CameraFitCommand) => void, avoidOverlays: boolean, scenePoints: readonly Point3[] = points) {
  const { runRevision, runSource } = useGeometryWorkspaceLink(), lastRun = useRef(runRevision), serial = useRef(0);
  const latest = useRef({ view, points, onFit, scenePoints }); latest.current = { view, points, onFit, scenePoints };
  const geometrySignature = JSON.stringify(points), commitSignature = JSON.stringify(scenePoints);
  useEffect(() => {
    if (lastRun.current === runRevision) return;
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
      const element = host.current, current = latest.current; if (!element || element.clientWidth < 1 || element.clientHeight < 1) return;
      const expected = (runSource ?? "").split("\n").flatMap(line => {
        const row = line.match(/^point ([ABC]) (\S+) (\S+) (\S+)$/); return row ? [{ id: row[1], x: Number(row[2]), y: Number(row[3]), z: Number(row[4]) }] : [];
      });
      if (expected.some(point => { const actual = current.scenePoints.find(candidate => candidate.id === point.id);
        return actual && Math.hypot(actual.x - point.x, actual.y - point.y, actual.z - point.z) > 1e-8; })) return;
      lastRun.current = runRevision;
      if (current.view && !constructionOutsideView(current.points, current.view, element.clientWidth, element.clientHeight)) return;
      const fit = fitConstructionPoints(current.points, -(10_000 + ++serial.current), avoidOverlays); if (fit) current.onFit(fit);
    }); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [runRevision, runSource, host, avoidOverlays, geometrySignature, commitSignature]);
}
