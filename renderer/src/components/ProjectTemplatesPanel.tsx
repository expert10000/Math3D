import React, { useState } from "react";
import { MATH3D_PROJECT_TEMPLATES, resolvePlatformJourneys, type Math3DProjectTemplateId, type PlatformCapabilitySnapshot } from "@math3d/core";

import { NOTEBOOK_STARTERS, type NotebookStarterId } from "../projects/notebookStarters";
import { CURATED_STUDIES, type CuratedStudy } from "../projects/curatedStudyCatalog";
import { curatedStudyHasLayout } from "../projects/curatedStudyProject";
import { qualifyCuratedStudy, type CuratedStudyQualification } from "../projects/curatedStudyQualification";
import type { ProjectLibraryEntry } from "../projects/projectLibrary";
export type ProjectStarterId = Math3DProjectTemplateId | NotebookStarterId;
const curatedStarterId = (item: CuratedStudy): ProjectStarterId | null =>
  item.route.kind === "project" ? item.route.starterId : null;
// List only entries with a dedicated, navigable in-app step flow.
const STEP_JOURNEY_IDS = new Set(["catenoid-evidence", "surface-mesh-probe"]);
const starters = [...MATH3D_PROJECT_TEMPLATES, ...NOTEBOOK_STARTERS.map(item => ({ ...item,
  steps: [item.id === "ripple-wave-study" ? "Open Surface first, then choose Graph, Mesh or Geometry from the Project tree. Find its Workbook citations and Notes in Project details → Documents." :
    item.id === "mesh-comparison-study" ? "In Projects, open Saved Mesh analysis results → View saved result trend. Pin two points to compare their recorded values." :
    item.id === "mesh-comparison-review" ? "In Projects, open Compare saved documents → Saved comparison review. Inspect three verified pairs and open either authored Note." :
    item.id === "mesh-subdivision-study" ? "In Projects → Compare saved documents, choose two generations of the same Mesh; its saved quality trend is also available." :
    item.id === "mesh-curvature-study" ? "Open Saved Mesh analysis results → View saved result trend, then select a recorded mean or Gaussian curvature scalar." :
    item.id === "mesh-trend-gap-study" ? "Open the saved quality trend to inspect the explicitly unrecorded middle generation." :
    item.id === "mesh-geometry-probe" ? "Open Compare saved documents → Mesh / Geometry · shared metres, then pick either source and save a coordinate observation." :
    item.id === "surface-mesh-probe" ? "Open Compare saved documents → Surface / Mesh · shared metres, then pick either source to mark its 3D coordinate in the other pane." :
    item.id === "surface-geometry-probe" ? "Open Compare saved documents → Surface / Geometry · shared metres, then pick either source and save a coordinate observation." :
    item.id === "field-line-profile-study" ? "Open the Field in Field Explorer, preview an XY slice, send a line profile to Graphs, then select a row to return to its exact Field position. Review the Study and Workbook in Projects." :
    "Find its Workbook and Notes in Projects → Contents."] }))];

export const PROJECT_STARTER_MODULES: Record<ProjectStarterId, readonly string[]> = {
  "catenary-study": ["Graph", "Curve", "Surface", "Notes"],
  "derivative-study": ["Graph", "Curve", "Analysis"],
  "spline-surface-lab": ["Curve", "Surface"],
  "curve-construction-study": ["Curve", "Surface"],
  "scene-topology-study": ["Geometry", "Topology"],
  "geometry-note-pins": ["Geometry", "Notes"],
  "coordinate-overlay-study": ["Geometry", "Analysis"],
  "surface-generation-study": ["Surface", "Analysis"],
  "catenoid-evidence": ["Surface", "Mesh", "Workbook", "Notes"],
  "edge-path-evidence": ["Mesh", "Analysis", "Workbook", "Notes"],
  "graph-derivative-notebook": ["Graph", "Curve", "Analysis", "Workbook", "Notes"],
  "curve-construction-notebook": ["Curve", "Surface", "Workbook", "Notes"],
  "ripple-wave-study": ["Graph", "Surface", "Mesh", "Geometry", "Workbook", "Notes"],
  "mesh-comparison-study": ["Mesh", "Analysis"],
  "mesh-comparison-review": ["Mesh", "Analysis", "Notes"],
  "mesh-subdivision-study": ["Mesh", "Analysis"],
  "mesh-curvature-study": ["Mesh", "Analysis"],
  "mesh-trend-gap-study": ["Mesh", "Analysis"],
  "mesh-geometry-probe": ["Mesh", "Geometry", "Notes"],
  "surface-mesh-probe": ["Surface", "Mesh", "Notes"],
  "surface-geometry-probe": ["Surface", "Geometry", "Notes"],
  "volume-isosurface-study": ["Volume", "Mesh", "Analysis", "Workbook"],
  "field-line-profile-study": ["3D vector field", "Graph", "Workbook"],
};

export const StarterArtwork: React.FC<{ id: ProjectStarterId }> = ({ id }) => <svg viewBox="0 0 320 152" aria-hidden="true" focusable="false">
  <defs><pattern id={`project-grid-${id}`} width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#dce6f3" strokeWidth="1" /></pattern></defs>
  <rect width="320" height="152" fill="#f5f9ff" /><rect width="320" height="152" fill={`url(#project-grid-${id})`} />
  {id === "catenary-study" && <><path d="M22 22 C62 128 111 105 160 102 C209 105 258 128 298 22" fill="none" stroke="#2563eb" strokeWidth="5" /><path d="M40 130H280" stroke="#8093af" strokeWidth="2" /><ellipse cx="160" cy="93" rx="53" ry="17" fill="none" stroke="#c77d21" strokeWidth="2" strokeDasharray="5 5" /></>}
  {id === "catenoid-evidence" && <><path d="M86 26C130 56 130 96 86 126L234 126C190 96 190 56 234 26Z" fill="#dbeafe" fillOpacity=".55" />
    <g fill="none" stroke="#70a5d7" strokeWidth="1.5"><ellipse cx="160" cy="26" rx="74" ry="17" /><ellipse cx="160" cy="51" rx="48" ry="12" /><ellipse cx="160" cy="76" rx="35" ry="9" /><ellipse cx="160" cy="101" rx="48" ry="12" /><ellipse cx="160" cy="126" rx="74" ry="17" /><path d="M108 14C142 50 142 100 108 138M135 10C153 50 153 102 135 142M185 10C167 50 167 102 185 142M212 14C178 50 178 100 212 138" /></g>
    <path d="M86 26C138 61 138 91 86 126M234 26C182 61 182 91 234 126" fill="none" stroke="#2563eb" strokeWidth="3" /></>}
  {id === "edge-path-evidence" && <><path d="M45 120L100 30H268L238 120Z" fill="#eaf3ff" stroke="#70a5d7" strokeWidth="2" />
    <path d="M63 90H248M81 60H258M156 30L109 120M212 30L174 120M45 120L156 30M109 120L212 30M174 120L268 30" fill="none" stroke="#93b5dc" strokeWidth="1.5" />
    <path d="M45 120L126 90L175 60L268 30" fill="none" stroke="#d97706" strokeWidth="5" strokeLinejoin="round" />
    {[ [45,120], [126,90], [175,60], [268,30] ].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="#d97706" stroke="#fff" strokeWidth="2" />)}</>}
  {(id.startsWith("mesh-") || id === "surface-mesh-probe") && <><path d="M42 105L89 64L132 105L89 145ZM111 85L162 36L213 85L162 134ZM190 66L248 12L304 66L248 122Z" fill="#dbeafe" stroke="#3976d7" strokeWidth="2" />
    <path d="M50 111L103 57L151 90L230 44L294 24" fill="none" stroke="#d97706" strokeWidth="4" />
    {[[50,111],[103,57],[151,90],[230,44],[294,24]].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#d97706" stroke="#fff" strokeWidth="2" />)}</>}
  {id === "surface-geometry-probe" && <><path d="M25 112Q85 18 150 112T295 112" fill="#dbeafe" stroke="#3976d7" strokeWidth="3" />
    <circle cx="220" cy="70" r="36" fill="#fde6d3" stroke="#e8793a" strokeWidth="3" />
    <path d="M79 100L220 70" stroke="#d97706" strokeWidth="3" strokeDasharray="5 5" /><circle cx="79" cy="100" r="6" fill="#d97706" /></>}
  {id === "ripple-wave-study" && <><path d="M25 76C50 25 74 25 99 76S148 127 173 76S222 25 247 76S271 127 296 76V112C271 163 247 163 222 112S173 61 148 112S99 163 74 112S50 61 25 112Z" fill="#dbeafe" stroke="#80abd9" strokeWidth="2" />
    <path d="M25 76C50 25 74 25 99 76S148 127 173 76S222 25 247 76S271 127 296 76M25 112C50 61 74 61 99 112S148 163 173 112S222 61 247 112S271 163 296 112" fill="none" stroke="#2563eb" strokeWidth="3" />
    <path d="M65 54V90M135 94V130M209 54V90M278 94V130" stroke="#70a5d7" strokeWidth="2" strokeDasharray="4 4" />
    {[ [65,54], [135,94], [209,54], [278,94] ].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#d97706" stroke="#fff" strokeWidth="2" />)}</>}
  {(id === "derivative-study" || id === "graph-derivative-notebook") && <><path d="M20 20 Q160 185 300 20" fill="none" stroke="#2563eb" strokeWidth="5" /><path d="M38 143L280 39" stroke="#db2777" strokeWidth="3" strokeDasharray="8 5" /><circle cx="210" cy="78" r="6" fill="#db2777" /></>}
  {id === "spline-surface-lab" && <><path d="M30 116 C88 12 148 137 205 42 S268 50 294 100" fill="none" stroke="#2563eb" strokeWidth="5" /><path d="M38 60Q150 0 280 60M38 91Q150 31 280 91M38 122Q150 62 280 122M86 35Q116 85 86 130M160 27Q190 82 160 122M234 35Q264 85 234 130" fill="none" stroke="#70a5d7" strokeWidth="2" /></>}
  {(id === "curve-construction-study" || id === "curve-construction-notebook") && <><path d="M48 120L82 78L115 103L151 40" fill="none" stroke="#2563eb" strokeWidth="5" /><path d="M151 40C194 20 248 32 264 72C247 119 194 130 151 104" fill="#dbeafe" stroke="#3984c9" strokeWidth="2" /><path d="M151 40C176 81 176 83 151 104M190 31C216 73 216 96 190 119M230 42C255 76 255 91 230 107" fill="none" stroke="#70a5d7" strokeWidth="2" /></>}
  {id === "scene-topology-study" && <><path d="M48 116L154 27L273 116Z" fill="#eaf3ff" stroke="#2563eb" strokeWidth="4" /><path d="M48 116L273 116M154 27L154 116" stroke="#93b5dc" strokeWidth="2" /><circle cx="48" cy="116" r="7" fill="#2563eb" /><circle cx="154" cy="27" r="7" fill="#2563eb" /><circle cx="273" cy="116" r="7" fill="#2563eb" /><circle cx="154" cy="116" r="7" fill="#e69b22" /></>}
  {id === "geometry-note-pins" && <><path d="M40 60L88 35L137 60L88 84Z" fill="#7c95ce" /><path d="M40 60V112L88 136V84Z" fill="#526daa" /><path d="M88 84V136L137 112V60Z" fill="#647fb7" /><circle cx="229" cy="85" r="47" fill="#2fa895" stroke="#178774" strokeWidth="3" /><circle cx="88" cy="35" r="8" fill="#f59e0b" stroke="#fff" strokeWidth="3" /><circle cx="229" cy="38" r="8" fill="#f59e0b" stroke="#fff" strokeWidth="3" /></>}
  {id === "coordinate-overlay-study" && <><rect x="55" y="34" width="102" height="84" rx="8" fill="#3976d7" fillOpacity=".55" stroke="#3976d7" strokeWidth="3" /><circle cx="180" cy="75" r="48" fill="#e8793a" fillOpacity=".48" stroke="#e8793a" strokeWidth="3" /><path d="M160 19V132M25 75H292" stroke="#64748b" strokeWidth="2" strokeDasharray="6 5" /><path d="M227 105l16 16 33-42" fill="none" stroke="#16856c" strokeWidth="7" strokeLinecap="round" /></>}
  {id === "surface-generation-study" && <><path d="M20 48Q88 155 155 48M165 115Q228 18 299 115" fill="none" stroke="#3976d7" strokeWidth="5" /><path d="M150 75h34m-13-12 13 12-13 12" fill="none" stroke="#e8793a" strokeWidth="4" strokeLinecap="round" /><path d="M30 124H145M175 124H290" stroke="#8093af" strokeWidth="2" /></>}
</svg>;

export const ProjectTemplatesPanel: React.FC<{ onPreview: (id: ProjectStarterId) => void; onOpen: (id: ProjectStarterId) => void; onNewCopy: (id: ProjectStarterId) => void;
  onPreviewCurated: (id: ProjectStarterId) => void; onOpenCurated: (id: ProjectStarterId) => void; onNewCuratedCopy: (id: ProjectStarterId) => void;
  view: "starters" | "studies"; onViewChange: (view: "starters" | "studies") => void; journeysOnly?: boolean;
  onImportQuantumScene?: () => void; quantumImportAvailable?: boolean; onOpenCasGallery?: () => void;
  casProvenance?: Readonly<{ projectTitle: string; definitions: readonly Readonly<{ label: string; revision: number }>[]; results: number }> | null;
  copies: Partial<Record<ProjectStarterId, ProjectLibraryEntry>>; guidedCopies: Partial<Record<ProjectStarterId, ProjectLibraryEntry>>;
  busy: boolean; query?: string; moduleFilter?: string; host?: PlatformCapabilitySnapshot;
  assetBytes?: Readonly<Record<string, number>>; guidedLimits?: Readonly<Record<string, string | null>> }> = ({ onPreview, onOpen, onNewCopy,
    onPreviewCurated, onOpenCurated, onNewCuratedCopy, onImportQuantumScene, quantumImportAvailable = false,
    onOpenCasGallery, casProvenance, copies, guidedCopies, view, onViewChange, journeysOnly = false,
    busy, query = "", moduleFilter = "All modules", host, assetBytes = {}, guidedLimits = {} }) => {
  const [id, setId] = useState<ProjectStarterId>("catenary-study");
  const activeView = journeysOnly ? "studies" : view;
  const matches = starters.filter(item => (moduleFilter === "All modules" || PROJECT_STARTER_MODULES[item.id].includes(moduleFilter)) &&
    `${item.title} ${item.description} ${PROJECT_STARTER_MODULES[item.id].join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));
  const guided = CURATED_STUDIES.filter(item => {
    if (journeysOnly && !STEP_JOURNEY_IDS.has(item.id)) return false;
    const starterId = curatedStarterId(item);
    const haystack = [item.question, item.objects, item.operations, item.insight, item.field,
      item.id === "catenoid-evidence" ? "Catenoid evidence journey" :
        item.id === "surface-mesh-probe" ? "Surface Mesh Geometry review journey" : "",
      starterId ? starters.find(starter => starter.id === starterId)?.title : item.route.kind === "verified-quantum-import" ? item.route.model : "CAS algebra examples"].join(" ").toLowerCase();
    return (moduleFilter === "All modules" || item.field === moduleFilter || moduleFilter === "Quantum scene" && item.field === "Quantum" ||
      starterId !== null && (PROJECT_STARTER_MODULES[starterId].includes(moduleFilter) ||
        item.id === "surface-mesh-probe" && moduleFilter === "Geometry")) &&
      haystack.includes(query.trim().toLowerCase());
  });
  const selected = matches.find(item => item.id === id) ?? matches[0];
  const galleryJourney = host ? resolvePlatformJourneys(host).gallery : null;
  const canCreateCopy = !galleryJourney || galleryJourney.mode === "open";
  return <section data-testid="project-templates" className="project-starters">
    {journeysOnly ? <h3>Journeys ({guided.length})</h3> : <div className="curated-study-switch" role="group" aria-label="Gallery view">
      <button type="button" data-testid="project-gallery-guided" aria-pressed={activeView === "studies"} onClick={() => onViewChange("studies")}>Guided Studies ({guided.length})</button>
      <button type="button" data-testid="project-gallery-all-starters" aria-pressed={activeView === "starters"} onClick={() => onViewChange("starters")}>All starters ({matches.length})</button>
    </div>}
    {activeView === "studies" && <>
      <p className="curated-study-intro">{journeysOnly ?
        "Open a connected step-by-step flow. Other guided examples remain under Starter projects → Guided Studies." :
        "Choose a scientific question, inspect its saved sources, and follow the stated limitations. Quantum cards require your own verified scene bundle; CAS examples save into a named Project."}</p>
      {!guided.length && <p className="project-gallery-empty">No guided Studies match. Try another search or module.</p>}
      <div className="curated-study-grid">{guided.map(item => <CuratedStudyCard key={item.id} item={item}
        starterTitle={curatedStarterId(item) ? starters.find(starter => starter.id === curatedStarterId(item))?.title : undefined}
        hasCopy={!!(curatedStarterId(item) && guidedCopies[curatedStarterId(item)!])} busy={busy}
        qualification={host ? qualifyCuratedStudy(item, host, { quantumChooser: quantumImportAvailable,
          casAvailable: !!onOpenCasGallery, measuredBytes: assetBytes[item.id],
          savedCopyLimit: item.route.kind === "project" && guidedCopies[item.route.starterId] ?
            guidedLimits[item.route.starterId] === undefined ? "Checking saved Project compatibility…" : guidedLimits[item.route.starterId] : null,
          source: assetBytes[item.id] === undefined ? "unmeasured" : item.route.kind === "project" && guidedCopies[item.route.starterId] ? "saved-copy" : "prepared-copy" }) : undefined}
        quantumImportAvailable={quantumImportAvailable} onImportQuantumScene={onImportQuantumScene} onOpenCasGallery={onOpenCasGallery}
        casProvenance={casProvenance}
        onOpen={onOpenCurated} onPreview={onPreviewCurated} onNewCopy={onNewCuratedCopy} />)}</div>
    </>}
    {activeView === "starters" && <>
    <div className="project-starters-heading"><div><h3>Starter projects <span className="project-gallery-count">{matches.length}</span></h3><p>Open creates your first copy, then resumes it. New copy starts a separate project.</p></div>
      <div className="project-starter-picker"><label>Choose starter
        <select data-testid="project-template-select" disabled={!selected} value={selected?.id ?? ""} onChange={(event) => setId(event.target.value as ProjectStarterId)}>
          {matches.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <button type="button" data-testid="project-template-preview" disabled={busy || !selected} onClick={() => { if (selected) onPreview(selected.id); }}>Preview selected</button>
      </div>
    </div>
    {!matches.length && <p className="project-gallery-empty">No starters match. Try another search or module.</p>}
    {galleryJourney?.reason && <p role="status" data-testid="project-starter-host-limit">{galleryJourney.reason} Saved starters remain available for preview when their sources verify.</p>}
    <div className="project-starter-grid">{matches.map((item) => <article key={item.id} className="project-starter-card" data-testid={`project-template-card-${item.id}`}>
      <div className="project-starter-art"><StarterArtwork id={item.id} /></div>
      <div className="project-starter-body"><div className="project-starter-modules">{PROJECT_STARTER_MODULES[item.id].map((module) => <span key={module}>{module}</span>)}</div>
        <h4>{item.title}</h4><p>{item.description}</p><small>{item.steps[0]}</small>
        <small data-testid={`project-template-copy-${item.id}`}>{copies[item.id] ? `Open resumes “${copies[item.id]!.title}”.` : "Open creates your first saved copy."}</small>
        <div className="project-starter-actions"><button type="button" data-testid={`project-template-open-${item.id}`} disabled={busy || !canCreateCopy} onClick={() => onOpen(item.id)}>Open</button>
          <button type="button" data-testid={`project-template-card-preview-${item.id}`} disabled={busy} onClick={() => { setId(item.id); onPreview(item.id); }}>Preview</button>
          {copies[item.id] && <button type="button" data-testid={`project-template-new-copy-${item.id}`} disabled={busy || !canCreateCopy} onClick={() => onNewCopy(item.id)}>New copy</button>}</div>
      </div>
    </article>)}</div>
    </>}
  </section>;
};

export const CuratedStudyCard: React.FC<{ item: CuratedStudy; starterTitle?: string; hasCopy: boolean; busy: boolean;
  qualification?: CuratedStudyQualification;
  casProvenance?: Readonly<{ projectTitle: string; definitions: readonly Readonly<{ label: string; revision: number }>[]; results: number }> | null;
  quantumImportAvailable: boolean; onImportQuantumScene?: () => void; onOpenCasGallery?: () => void;
  onOpen: (id: ProjectStarterId) => void; onPreview: (id: ProjectStarterId) => void; onNewCopy: (id: ProjectStarterId) => void }> =
  ({ item, starterTitle, hasCopy, busy, qualification, casProvenance, quantumImportAvailable, onImportQuantumScene, onOpenCasGallery, onOpen, onPreview, onNewCopy }) => {
    const starter = item.route.kind === "project" ? item.route.starterId : null;
    const quantum = item.route.kind === "verified-quantum-import";
    const catenoidJourney = item.id === "catenoid-evidence";
    const stepJourney = STEP_JOURNEY_IDS.has(item.id);
    const title = catenoidJourney ? "Catenoid evidence journey" :
      item.id === "surface-mesh-probe" ? "Surface, Mesh and Geometry review journey" :
      starterTitle ?? (quantum ? item.route.model.toUpperCase() : item.route.kind === "cas-gallery" ? "Algebra structures" : item.question);
    return <article className="curated-study-card" data-testid={`curated-study-card-${item.id}`}
      aria-labelledby={`curated-study-title-${item.id}`}>
      <div className="curated-study-art">{starter ? <StarterArtwork id={starter} /> :
        <div className="curated-study-quantum-art" aria-hidden="true">{quantum ? "ψ" : "𝔄"}</div>}</div>
      <div className="curated-study-content">
        <div className="curated-study-badges"><span>{item.field}</span><span>{qualification ? `${qualification.mode} on this host` : item.platforms.join(" · ")}</span>
          <span>{catenoidJourney ? "4-step guided journey" : item.id === "surface-mesh-probe" ? "3-step guided journey" : starter ? curatedStudyHasLayout(starter) ? "Saved Study layout" : "Built-in Project" : quantum ? "External verified scene" : "Built-in algebra examples"}</span>
          {item.id === "surface-mesh-probe" && <span>Surface · Mesh · Geometry</span>}</div>
        {qualification?.reason && <p role="status" data-testid={`curated-study-limit-${item.id}`}>{qualification.reason}</p>}
        <h4 id={`curated-study-title-${item.id}`}>{title}</h4>
        <p className="curated-study-question">{item.question}</p>
        {catenoidJourney && <p>Separate guided copy of the Catenoid Evidence Notebook. Open it for the Study → Curvature → Comparison → Workbook tabs.</p>}
        {item.route.kind === "cas-gallery" && casProvenance && <div data-testid="curated-study-cas-provenance">
          <strong>Saved in {casProvenance.projectTitle}</strong>
          <p>{casProvenance.definitions.length} exact definitions · {casProvenance.results} saved computation records</p>
          <ul>{casProvenance.definitions.slice(0, 4).map((record, index) =>
            <li key={`${record.label}:${index}`}>{record.label} · revision {record.revision}</li>)}</ul>
          <button type="button" disabled={busy || !onOpenCasGallery} onClick={onOpenCasGallery}>Review saved provenance in CAS</button>
        </div>}
        {item.route.kind === "cas-gallery" && <p data-testid="curated-study-cas-compute-limit">Bundled definitions and saved evidence can be reviewed offline. Live calculations require a separately verified Compute route.</p>}
        <dl><div><dt>Objects</dt><dd>{item.objects}</dd></div><div><dt>Do</dt><dd>{item.operations}</dd></div>
          <div><dt>Learn</dt><dd>{item.insight}</dd></div></dl>
        <details><summary>Requirements and limits</summary>
          <p><strong>Prerequisites:</strong> {item.prerequisites}</p><p><strong>Assets:</strong> {qualification?.measuredBytes !== null && qualification?.measuredBytes !== undefined ?
            `${qualification.measuredBytes.toLocaleString()} bytes measured from the ${qualification.source.replace("-", " ")}; ${item.approximateAssets}` :
            `Not measured until a Project copy is prepared. ${item.approximateAssets}`}</p>
          <p><strong>Offline:</strong> {qualification?.offline ?? item.offline}</p><p><strong>First open:</strong> {item.firstOpen}</p>
          <p><strong>Reset:</strong> {item.reset}</p><p><strong>Limit:</strong> {item.limitation}</p>
        </details>
        <div className="curated-study-actions">{starter ? <>
          <button type="button" data-testid={`curated-study-open-${item.id}`} aria-label={stepJourney ? `${hasCopy ? "Continue" : "Open"} ${title}` : `${hasCopy ? "Resume" : "Open"} ${title} Project`} disabled={busy || qualification?.mode !== undefined && qualification.mode !== "open"} onClick={() => onOpen(starter)}>{stepJourney ? hasCopy ? "Continue journey" : "Open journey" : hasCopy ? "Resume Project" : "Open Project"}</button>
          <button type="button" data-testid={`curated-study-preview-${item.id}`} aria-label={`Preview ${title}`} disabled={busy || qualification?.mode === "unavailable"} onClick={() => onPreview(starter)}>Preview</button>
          {hasCopy && <button type="button" data-testid={`curated-study-reset-${item.id}`} aria-label={`Create new ${title} Project copy`} disabled={busy || qualification?.mode !== undefined && qualification.mode !== "open"} onClick={() => onNewCopy(starter)}>New copy</button>}
        </> : quantum ? <button type="button" data-testid={`curated-study-import-${item.id}`}
          aria-label={`Choose verified ${title} scene bundle`}
          disabled={busy || qualification?.mode !== undefined && qualification.mode !== "open" || !quantumImportAvailable || !onImportQuantumScene} onClick={onImportQuantumScene}>
        Choose verified scene bundle</button> : <button type="button" data-testid="curated-study-open-cas-structures"
          aria-label={`Open ${title} CAS examples`}
          disabled={busy || qualification?.mode !== undefined && qualification.mode !== "open" || !onOpenCasGallery} onClick={onOpenCasGallery}>Open CAS examples</button>}</div>
        {quantum && !quantumImportAvailable && <small>{qualification?.reason ?? "Scene import requires the desktop app."}</small>}
      </div>
    </article>;
  };
