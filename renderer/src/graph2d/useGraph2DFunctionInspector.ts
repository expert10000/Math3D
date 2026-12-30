import {commitBounds} from "./inspectorIntervals";
import { useEffect, useMemo, useState } from "react";
import {
  inspectGraph2DFunctionPoint, inspectGraph2DFunctionRange, structuralHash,
  type Graph2DDocument, type Graph2DGraphObject, type Graph2DFunctionRangeRequest,
} from "@math3d/core";
import type { FunctionInspectorReply } from "./graph2dFunctionInspectorWorker";

type Mode = Graph2DFunctionRangeRequest["mode"] | "point";
type Line = "tangent" | "normal";

export function useGraph2DFunctionInspector(document: Graph2DDocument, selected: Graph2DGraphObject | undefined, enabled: boolean) {
  const [mode, setMode] = useState<Mode>("point");
  const [position, setPosition] = useState<{ key: string; x: number } | null>(null);
  const [lines, setLines] = useState({ tangent: true, normal: true });
  const [history,save]=useState<readonly Graph2DFunctionRangeRequest[]>([]);
  const [second,choose]=useState("");
  const [third, chooseThird] = useState("");
  const [armed,arm]=useState(false);
  const requested=history.at(-1)??null;
  const [response, setResponse] = useState<{ key: string; reply: FunctionInspectorReply } | null>(null);
  const object = selected?.kind === "explicit-cartesian" ? selected : null;
  useEffect(()=>{save([]);choose("");chooseThird("");arm(false);},[object?.id,document.identity.id,document.identity.structuralHash]);
  useEffect(()=>{arm(false);},[mode,enabled]);
  const probe = document.selection.probe;
  const positionKey = JSON.stringify([object?.id, probe?.x, probe?.y]);
  const moved = enabled && position?.key === positionKey;
  useEffect(() => { setPosition(null); }, [positionKey]);
  const x = object ? Math.max(object.domain.min, Math.min(object.domain.max, moved ?
    position.x : probe?.x ?? object.domain.min / 2 + object.domain.max / 2)) : 0;
  const point = useMemo(() => enabled && mode === "point" && object ?
    inspectGraph2DFunctionPoint(document, object.id, x) : null, [enabled, mode, object, document, x]);
  const request = enabled && requested?.objectId === object?.id && requested?.mode === mode ? requested : null;
  const key = request ? structuralHash({ request, identity: document.identity }) : "";
  useEffect(() => {
    if (!request) return;
    let active = true;
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const publish = (reply: FunctionInspectorReply) => { if (active) setResponse({ key, reply }); };
    const fallback = () => {
      worker?.terminate();
      worker = null;
      timer = setTimeout(() => {
        try { publish({ result: inspectGraph2DFunctionRange(document, request) }); }
        catch (error) { publish({ error: (error as Error).message }); }
      }, 0);
    };
    if (typeof Worker === "undefined") fallback();
    else try {
      worker = new Worker(new URL("./graph2dFunctionInspectorWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<FunctionInspectorReply>) => publish(event.data);
      worker.onerror = fallback;
      worker.postMessage({ document, request });
    } catch { fallback(); }
    return () => { active = false; worker?.terminate(); if (timer !== null) clearTimeout(timer); };
  }, [key]);
  const reply = response?.key === key ? response.reply : null;
  const pointActive = !!point && (moved || !!probe);
  const plotPoint = pointActive && point.differential?.point && object ?
    { objectId: object.id, ...point.differential.point } : null;
  const toggleLine = (line: Line) => {
    setLines(current => pointActive ? { ...current, [line]: !current[line] } :
      { tangent: line === "tangent", normal: line === "normal" });
    if (!pointActive) setPosition({ key: positionKey, x });
  };
  return {
    others:document.source.objects.filter(o=>o.kind==="explicit-cartesian"&&o.id!==object?.id),
    enabled, object, mode, setMode, x, point, lines, toggleLine, pointActive, plotPoint,
    setX: (value: number) => setPosition({ key: positionKey, x: value }),
    range: reply && "result" in reply ? reply.result : null,
    error: reply && "error" in reply ? reply.error : null,
    running: !!request && !reply,
    second, third, choose: (value: string) => { choose(value); if (!value || third === value) chooseThird(""); }, chooseThird,
    armed:armed&&enabled&&!!object&&(mode==="region"||mode==="interval"),arm,
    shared:enabled&&requested&&requested.objectId===object?.id&&requested.mode!=="global"?requested:null,
    analyze:(r:Graph2DFunctionRangeRequest)=>{arm(false);save(h=>commitBounds(h,r));},
    canUndo:history.length>0,undo:()=>{
      const previous=history.at(-2);
      save(h=>h.slice(0,-1));arm(false);choose(previous?.secondObjectId??"");
      chooseThird(previous?.thirdObjectId ?? "");
      if(previous)setMode(previous.mode);
    },
  };
}

export type Graph2DFunctionInspectorModel = ReturnType<typeof useGraph2DFunctionInspector>;
