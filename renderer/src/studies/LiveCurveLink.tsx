import { useEffect, useMemo, useRef, useState } from "react";
import type { Graph2DDocument, Graph2DSelection } from "@math3d/core";
import { pointTableStore } from "../graph2d/pointTableStore";
import { profileCursor, type ProfileLink } from "./studyProfile";

type Props = {
  mode: "graphs" | "curves"; link: ProfileLink; document: Graph2DDocument; fingerprint: string;
  fraction: number; moveCurve: (value: number) => void; moveGraph: (selection: Graph2DSelection) => void;
};
/** The table location is the normalized Curve station. Duplicate abscissae are never resolved by proximity. */
export function LiveCurveLink(props: Props) {
  const { mode, link, document, fingerprint, fraction } = props;
  const [enabled, enable] = useState(false);
  const cursor = useMemo(() => profileCursor(document, link, fingerprint, pointTableStore), [document,link,fingerprint]);
  const valid = cursor && !("error" in cursor) ? cursor : null;
  const scope = valid ? link.hash : null;
  const local = mode === "graphs" ? valid?.location : fraction;
  const latest = useRef({props,valid});
  latest.current = {props,valid};
  const socket = useRef<BroadcastChannel | null>(null);
  const suppress = useRef<number | null>(null);
  const [status,message] = useState("");
  function applyStation(value: number) {
    const {props:p,valid:c} = latest.current;
    if (!c) return false;
    const i = p.link.locations.indexOf(value);
    const selection = i<0 ? null : c.selection(i);
    if (!selection) {message("No exact Graph sample at this station");return false;}
    if (p.fraction !== value) p.moveCurve(value);
    if (c.location !== value) p.moveGraph(selection);
    message("Linked station " + value);
    return true;
  }
  useEffect(() => {
    suppress.current=null;
    if (!enabled || !scope || typeof BroadcastChannel === "undefined") return;
    const channel=new BroadcastChannel("math3d.live-profile.v1."+scope);
    const seen=new Map<string,number>();
    channel.onmessage=({data})=>{
      if (data?.revision!==scope || typeof data.sender!=="string" || !Number.isSafeInteger(data.sequence) ||
          data.sequence <= (seen.get(data.sender)??0) || !Number.isFinite(data.station)) return;
      seen.set(data.sender,data.sequence);
      if(applyStation(data.station)) suppress.current=data.station;
    };
    socket.current=channel;
    return ()=>{channel.close();socket.current=null;};
  },[enabled,scope]);
  const sequence=useRef(0);
  const [sender]=useState(()=>crypto.randomUUID());
  useEffect(()=>{
    if (!enabled || !scope || local==null) return;
    if(suppress.current===local){suppress.current=null;return;}
    suppress.current=null;
    if(applyStation(local)) socket.current?.postMessage({revision:scope,sender,sequence:++sequence.current,station:local});
  },[enabled,scope,local,mode,sender]);
  if(!valid) return null;
  return <div className="study-actions"><label><input type="checkbox" checked={enabled}
    onChange={e=>enable(e.target.checked)}/> Link live Graph and Curve stations</label>
    {enabled && <output>{status}</output>}</div>;
}
