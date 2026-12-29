import type { StudyModule } from "./StudyDialog";
import type { studyChoices } from "./ViewerStudies";

export const galleryModules = ["Graph", "Curves", "Mesh", "Geometry"] as const;
export type GalleryModule = typeof galleryModules[number];
export type GalleryStudy = {
  id: string; title: string; category: string; description: string; stages?: string[];
} & ({ module: StudyModule; step: number } | { module: "Geometry" } | { module: "Graph"; laboratory: true });

const graph: GalleryStudy[] = [
  { id: "function", module: "Graph", step: 0, category: "Differential calculus", title: "Derivatives and limits",
    description: "Move a probe on f(x), compare one-sided limits and locate corners or poles." },
  { id: "integral", module: "Graph", step: 1, category: "Integral calculus", title: "Area and critical points",
    description: "Vary the interval, compare signed and absolute area, then inspect extrema and residuals." },
  { id: "dynamics", module: "Graph", step: 2, category: "Differential equations", title: "Fields and trajectories",
    description: "Change the initial state and rate. Follow the numerical solution and publish the model in Graph." },
  { id: "sweep", module: "Graph", step: 3, category: "Parameter exploration", title: "Parameter sweep",
    description: "Compare values, derivatives or integrals across 13 coefficients. Publish the response as a point series." },
  { id: "complex-analysis", module: "Graph", laboratory: true, category: "Complex analysis", title: "RH Laboratory",
    description: "Explore real and complex powers, discrete Dirichlet terms and their finite sums." },
];
const curves: GalleryStudy[] = [
  { id: "curvature", module: "Curves", step: 0, category: "Differential geometry", title: "Curvature and torsion",
    description: "Probe a station along the curve and follow its curvature and torsion in Graph." },
  { id: "frames", module: "Curves", step: 1, category: "Differential geometry", title: "Frames and intersections",
    description: "Compare Frenet and Bishop frames, then check the curve for self-contact." },
  { id: "sweep", module: "Curves", step: 2, category: "Surface generation", title: "Tube and ribbon sweeps",
    description: "Choose a moving frame and section size. Inspect the surface and send a snapshot to Mesh." },
  { id: "arc", module: "Curves", step: 3, category: "Integral geometry", title: "Arc-length integrals",
    description: "Move along a curve by distance and plot total curvature and accumulated signed torsion in Graph." },
];
const recorded: GalleryStudy[] = [
  { id: "stations", module: "Curves", step: 0, category: "Recorded path", title: "Vertex stations",
    description: "Inspect original vertices and measure distance along a recorded path." },
  { id: "turns", module: "Curves", step: 1, category: "Recorded path", title: "Turning angles",
    description: "Identify sharp changes of direction and plot discrete turns against arc length in Graph." },
];
const mesh: GalleryStudy[] = [
  { id: "topology", module: "Mesh", step: 0, category: "Surface analysis", title: "Topology and curvature",
    description: "Inspect boundaries and angle defects. Compare discrete curvature with the Euler characteristic." },
  { id: "refine", module: "Mesh", step: 1, category: "Mesh editing", title: "Refinement and repair",
    description: "Compare the selected patch before and after a split, seam join or winding repair. Keep a separate Geometry copy." },
  { id: "sections", module: "Mesh", step: 2, category: "Measurement", title: "Cross-sections",
    description: "Slide a plane through the mesh, measure a loop and transfer its path to Curves." },
  { id: "solid", module: "Mesh", step: 3, category: "Qualification", title: "Solid and volume",
    description: "Check shell topology, winding and intersection coverage before reading a volume." },
  { id: "geodesic", module: "Mesh", step: 4, category: "Intrinsic geometry", title: "Geodesic distances",
    description: "Compare the chord, heat estimate and shortest edge path. Follow the path in Curves." },
  { id: "convergence", module: "Mesh", step: 5, category: "Numerical analysis", title: "Distance convergence",
    description: "Refine the same surface, compare intrinsic distance estimates and plot the sequence in Graph." },
  { id: "volume", module: "Mesh", step: 6, category: "Measurement", title: "Volume by sections",
    description: "Integrate net areas of parallel cuts, compare the shell volume and open a selected cross-section." },
];

export function galleryStudies(choices: typeof studyChoices, isRecorded: boolean): GalleryStudy[] {
  return [...graph, ...(isRecorded ? recorded : curves), ...mesh,
    ...choices.map(choice => ({ ...choice, module: "Geometry" as const }))];
}

export function filterStudies(items: GalleryStudy[], scope: GalleryModule | "All", query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return items.filter(item => {
    if (scope !== "All" && item.module !== scope) return false;
    const text = [item.module, item.category, item.title, item.description, ...(item.stages ?? [])].join(" ").toLowerCase();
    return words.every(word => text.includes(word));
  });
}
