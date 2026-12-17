import { useState } from "react";
import { createRoot } from "react-dom/client";
import { createAtlasReference, createAtlasSurfaceDocument } from "@math3d/core";
import { NativeSurfaceAtlasPanel } from "../../src/components/NativeSurfaceAtlasPanel";
import { NativeGeometryStudyPanel } from "../../src/components/NativeGeometryStudyPanel";

function Fixture() {
  const [source, setSource] = useState(() => createAtlasSurfaceDocument(createAtlasReference("torus")));
  return <main style={{ maxWidth: 900 }}>
    <NativeSurfaceAtlasPanel current={source} onOpen={reference => setSource(createAtlasSurfaceDocument(reference))} />
    <NativeGeometryStudyPanel key={source.identity.id} source={source} context="Surface" />
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
