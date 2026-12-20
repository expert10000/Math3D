import { createContext } from "react";
import type { SurfaceMeshData } from "./surfaceMesh";

// Transfer the selected triangles directly. Resampling the source chart would
// invalidate the correspondence between measurements and the Mesh workspace.
export const StudyMeshContext = createContext<((mesh: SurfaceMeshData) => void) | null>(null);
