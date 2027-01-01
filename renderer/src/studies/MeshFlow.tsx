import { faceWorkbook, replayFaceWorkbook, replayFaceReport } from "./journeyWorkbook";
import { planeDownload } from "../graph2d/PlaneActions";
import { faceProfile, journeyReading, type Field } from "./journeyFields";
import { draftMesh } from "./studyDraft";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { revisionState, refreshPatch } from "./studyRevision";
import { refinementJourney, visit as recordVisit, type Presentation } from "../journeys/nativeRegistry";
import { GeometryView, GeometryViewerChoice } from "./StudyStrip";
import { studyInput, studySelection, type ViewerMode } from "./studyWorkspace";
import { remapStation, analyzePreview, flowSteps, routeWallStation, type FlowStage, type StudyFields } from "./flowAnalysis";
import { attributeKey, readFlow, checkSource, saveJourney, startJourney, changeBranch, type JourneyState, type FlowRecord } from "./meshFlowProject";
import React, { useEffect, useCallback, useMemo, useRef, useState } from "react";
import { SurfaceViewer, type CameraSyncState, type CameraFitCommand } from "../components/SurfaceViewer";
import { meshFingerprint, handoff, compatibleCamera, type SourceBody, type Handoff } from "./meshHandoff";
import { displayValue as fmt } from "../geometry/viewerMeasurements";
import { inspectPatch, refine, selection } from "./meshRefinement";
import { tubeWallProfile, type HistoricalStudyProfile, type LinkedProfile } from "./studyProfile";
import { ProfilePlot } from "./ProfilePlot";
import { readRouteRepairComparison, routeRepairReading, type RouteRepairComparison } from "./routeRepairComparison";
import { captureComparisonMesh, readComparisonMesh, type MeshSnapshot, type writeComparisonView } from "./comparisonCheckpoint";
import { loadRepairArchive, MAX_REPAIR_ARCHIVE_BYTES, recoverRepairArchive, repairArchiveBytes, storeRepairArchive, type RepairArchiveRef } from "./repairArchive";
import { downloadStudyBlob } from "../projects/studyComparisonExport";
import { tubePreviewKey, type resolveTubeProfile } from "./tubeProfileSource";
import "./meshFlow.css";

type Options = {
  inspectConstruction?: (id: string, affected: boolean) => void;
  publishProfile?: (profile: LinkedProfile, historical?: HistoricalStudyProfile) => void;
  openProfileStation?: (profile: LinkedProfile, index: number) => boolean;
  geometryView: ViewerMode;
  replacement: (id: string) => string | undefined;
  resolve: (id: string) => SourceBody | null;
  enter: () => void;
  meshWorkspace: boolean;
  apply: (
    source: Handoff,
    output: ReturnType<typeof refine>,
    detached: boolean,
    undo?: FlowRecord | null,
  ) => void;
  back: (id: string, camera: CameraSyncState | null, view: ViewerMode) => void;
  camera: React.RefObject<CameraSyncState | null>;
};
export function useMeshFlow(options: Options) {
  const [journey, setJourney] = useState<JourneyState | null>(null);
  const [fields, setFields] = useState<StudyFields | null>(null);
  const [viewer, setViewer] = useState<ViewerMode>("guided");
  const [source, setSource] = useState<Handoff | null>(null);
  const [active, show] = useState(false),
    [inMesh, visit] = useState(false),
    [warning, warn] = useState("");
  const geometryCamera = useRef<CameraSyncState | null>(null),
    meshCamera = useRef<CameraSyncState | null>(null);
  const [analyzing, analyze] = useState(false);
  const analysisCamera = useRef<CameraSyncState | null>(null);
  const [analysisPose, setAnalysisPose] = useState<CameraSyncState | null>(null);
  const analysisTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(analysisTimer.current), []);
  const rememberAnalysis = useCallback((c: CameraSyncState) => {
    analysisCamera.current = c;
    window.clearTimeout(analysisTimer.current);
    analysisTimer.current = window.setTimeout(() => setAnalysisPose(analysisCamera.current), 160);
  }, []);
  const [fit, fitToBody] = useState<CameraFitCommand | null>(null);
  const [details, showDetails] = useState(true);
  const [comparisonKey, compare] = useState<string | null>(null);
  const [pose, setPose] = useState<CameraSyncState | null>(null);
  const poseTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(poseTimer.current), []);
  const remember = useCallback((c: CameraSyncState) => {
    meshCamera.current = c;
    window.clearTimeout(poseTimer.current);
    poseTimer.current = window.setTimeout(() => setPose(meshCamera.current), 160);
  }, []);
  function reframe() {
    const b = source?.metrics.bounds;
    if (!b) return;
    const [x, y, z] = b.min.map((a, i) => (a + b.max[i]) / 2);
    const radius = Math.hypot(...b.min.map((a, i) => b.max[i] - a)) / 2;
    fitToBody((prev) => ({ token: (prev?.token ?? 0) + 1, center: { x, y, z }, radius, padding: 1.24 }));
  }
  const [draft, setDraft] = useState<SurfaceMeshData | null>(null);
  const [pending, restoreLater] = useState<FlowRecord | null>(null);
  const [resuming, resume] = useState<false | "mesh" | "analysis">(false);
  const [overlay, toggle] = useState(true);
  const [wireframe, wire] = useState(true);
  const live = useMemo(
    () => (source && active ? options.resolve(source.id) : null),
    [active, source, options.resolve],
  );
  const revision = useMemo(
    () => (source && active ? revisionState(source, live) : null),
    [active, source, live],
  );
  const attributes = useMemo(() => live && attributeKey(live), [live]);
  const attributeChange = !!journey && !!live && journey.attributes !== attributes;
  const stale = (!!revision && revision.state !== "current") || attributeChange;
  const [refreshNote, noteRefresh] = useState("");
  const [comparison, setComparison] = useState<RouteRepairComparison | null>(null);
  const [repairSnapshot, setRepairSnapshot] = useState<{before: SurfaceMeshData; encoded?: MeshSnapshot; revision: string} | null>(null);
  const [repairArchive,setRepairArchive]=useState<{ref:RepairArchiveRef; revision:string}|null>(null);
  const [repairArchiveStatus,setRepairArchiveStatus]=useState("");
  const [comparisonView, saveComparisonView] = useState<ReturnType<typeof writeComparisonView>>();
  useEffect(() => {
    if (stale) showDetails(true);
  }, [stale]);
  const [face, pick] = useState(0),
    [ring, expand] = useState(false),
    [preview, setPreview] = useState(false);
  const [probe, inspect] = useState<number | null>(null);
  const data = useMemo(() => (source ? inspectPatch(source.mesh) : null), [source]);
  const attempt = useMemo(() => {
    if (!data || !preview) return null;
    try {
      return { output: refine(data, face, ring) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [data, face, ring, preview]);
  const output = attempt?.output;
  const input = useMemo(() => (source ? studyInput(source, output) : null), [source, output]);
  const selected = studySelection(face, probe, output);
  const previewId = output ? input?.fingerprint : null;
  const revisionKey = active && !stale && source && previewId ? tubePreviewKey(source, previewId) : null;
  const comparisonScope = revisionKey && journey && inMesh ? revisionKey + "/" + journey.id : null;
  useEffect(() => { compare(null); }, [comparisonScope]);
  const repairComparison = useMemo(() => source && !stale ? readRouteRepairComparison(comparison, source, previewId ?? null) : null,
    [comparison, source, previewId, stale]);
  const repairMeshes = useMemo(() => repairSnapshot && output && repairComparison && repairSnapshot.revision === previewId
    ? {before:repairSnapshot.before,after:output.mesh} : null,[repairSnapshot,output,repairComparison,previewId]);
  const beforeFingerprint=repairComparison?.previous.previewFingerprint;
  const beforeFace=repairComparison?.previous.face;
  useEffect(()=>{
    if(!repairArchive || repairSnapshot || repairArchive.revision!==previewId || !beforeFingerprint || beforeFace===undefined)return;
    let active=true;
    setRepairArchiveStatus("Restoring historical mesh…");
    loadRepairArchive(repairArchive.ref,beforeFingerprint,beforeFace).then(before=>{
      if(active){setRepairSnapshot({before,revision:repairArchive.revision});setRepairArchiveStatus("");}
    },error=>{if(active)setRepairArchiveStatus(error.message);});
    return ()=>{active=false;};
  },[repairArchive,repairSnapshot,previewId,beforeFingerprint,beforeFace]);
  useEffect(()=>{
    if(!repairSnapshot || repairSnapshot.encoded || repairArchive?.revision===repairSnapshot.revision)return;
    let active=true;
    setRepairArchiveStatus("Archiving historical mesh…");
    Promise.resolve().then(()=>storeRepairArchive(repairArchiveBytes(repairSnapshot.before))).then(ref=>{
      if(active){setRepairArchive({ref,revision:repairSnapshot.revision});setRepairArchiveStatus("Historical mesh archived.");}
    },error=>{if(active)setRepairArchiveStatus(error.message);});
    return ()=>{active=false;};
  },[repairSnapshot,repairArchive]);
  const activeRepair = useRef({previewId,beforeFingerprint,beforeFace,repairArchive});
  activeRepair.current={previewId,beforeFingerprint,beforeFace,repairArchive};
  async function importRepairArchive(file:File) {
    const revision=activeRepair.current;
    if(!revision.previewId || !revision.beforeFingerprint || revision.beforeFace===undefined)return;
    if(file.size>MAX_REPAIR_ARCHIVE_BYTES){setRepairArchiveStatus("Choose a repair archive under 32 MiB.");return;}
    try {
      const bytes=new Uint8Array(await file.arrayBuffer());
      const before=recoverRepairArchive(bytes,revision.beforeFingerprint,revision.beforeFace,revision.repairArchive?.ref);
      const ref=await storeRepairArchive(bytes);
      if(activeRepair.current.previewId!==revision.previewId || activeRepair.current.beforeFingerprint!==revision.beforeFingerprint)return;
      setRepairArchive({ref,revision:revision.previewId});
      setRepairSnapshot({before,revision:revision.previewId});
      setRepairArchiveStatus("Historical mesh verified and imported.");
    }catch(error){setRepairArchiveStatus((error as Error).message);}
  }
  const replacement = source?.route && stale ? options.replacement(source.id) : undefined;
  const analysis = useMemo(() => {
    if (!analyzing || !output || !source || stale) return null;
    try {
      const start = performance.now();
      const report = analyzePreview(source, output, fields);
      return { report, elapsedMs: performance.now() - start };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [analyzing, source, output, fields, stale]);
  const stage: FlowStage = !inMesh ? "geometry" : analyzing ? "analysis" : "mesh";
  // Keep history in sync with native tab changes and Graph return, too.
  const checkpointStep = inMesh ? stage : resuming || "geometry";
  const run = useMemo(() => {
    if (!journey) return null;
    const visits = recordVisit(journey.visits, checkpointStep);
    const geometry = options.geometryView === "full" && journey.split.geometry;
    const mesh = viewer === "full" && journey.split.mesh;
    if (visits === journey.visits && geometry === journey.split.geometry && mesh === journey.split.mesh) return journey;
    return { ...journey, visits, split: { geometry, mesh } };
  }, [journey, checkpointStep, options.geometryView, viewer]);
  useEffect(() => {
    if (run !== journey) setJourney(run);
  }, [run, journey]);
  const split = run?.split[inMesh ? "mesh" : "geometry"];
  function focusSection() {
    if (!source?.route || probe === null || !output) return;
    const k = source.route.station[output.parents[probe]];
    if (k == null) return;
    const points = source.route.samples[k].lines[0].slice(0, -1);
    const center = points.reduce(
      (c, p) => ({
        x: c.x + p.x / points.length,
        y: c.y + p.y / points.length,
        z: c.z + p.z / points.length,
      }),
      { x: 0, y: 0, z: 0 },
    );
    const radius =
      2.6 * Math.max(...points.map((p) => Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z)));
    fitToBody((prev) => ({ token: (prev?.token ?? 0) + 1, center, radius, padding: 1.16 }));
  }
  function navigate(step: FlowStage) {
    if (step === stage) return;
    if (step === "geometry") {
      back();
      return;
    }
    if (!source || stale || (step === "analysis" && !output)) return;
    if (!inMesh) open();
    fitToBody(null);
    showDetails(viewer === "guided" || (run?.guides?.mesh ?? !!run?.split.mesh));
    setAnalysisPose(analysisCamera.current);
    analyze(step === "analysis");
    if (step === "analysis" && output && probe === null) inspect(output.parents.indexOf(face));
  }
  const marked = useMemo(() => {
    if (!data || !data.faces[face]) return null;
    const chosen = new Set(selection(data, face, ring));
    const shown = output?.inspection ?? data,
      p = shown.mesh.positions;
    const lines = shown.faces.flatMap((tri, i) => {
      if (probe !== null ? probe !== i : !chosen.has(output?.parents[i] ?? i)) return [];
      return [[...tri, tri[0]].map((j) => ({ x: p[3 * j], y: p[3 * j + 1], z: p[3 * j + 2] }))];
    });
    const parent = probe !== null ? output?.parents[probe] : undefined;
    const station = parent !== undefined ? source?.route?.station[parent] : null;
    const sample = station != null ? source?.route?.samples[station] : null;
    return [
      ...(sample
        ? [{ lines: sample.lines, color: 0xda2864, opacity: 1, renderOrder: 949, widthPixels: 3 }]
        : []),
      { lines, color: inMesh ? 0xff9c18 : 0x075678, opacity: 0.98, renderOrder: 950, widthPixels: 4 },
    ];
  }, [data, face, ring, output, probe, inMesh, source]);
  function enterPreview(value: boolean) {
    noteRefresh("");
    setDraft(null);
    setFields(null);
    analyze(false);
    window.clearTimeout(analysisTimer.current);
    analysisCamera.current = null;
    setAnalysisPose(null);
    inspect(null);
    setPreview(value);
  }
  function choose(index: number) {
    if (stale || !Number.isSafeInteger(index)) return;
    if (output) {
      if (output.parents[index] !== undefined) inspect(index);
    } else if (data?.faces[index]) {
      pick(index);
      inspect(null);
    }
  }
  function restore(value: unknown) {
    setRepairSnapshot(null);
    setRepairArchive(null);
    setRepairArchiveStatus("");
    saveComparisonView(undefined);
    setJourney(null);
    window.clearTimeout(poseTimer.current);
    window.clearTimeout(analysisTimer.current);
    setComparison(null);
    setDraft(null);
    setFields(null);
    toggle(true);
    analyze(false);
    show(false);
    visit(false);
    setSource(null);
    warn("");
    restoreLater(null);
    resume(false);
    try {
      restoreLater(readFlow(value));
    } catch (e) {
      warn((e as Error).message);
      show(true);
    }
  }
  useEffect(() => {
    if (!pending) return;
    restoreLater(null);
    show(true);
    showDetails(true);
    fitToBody(null);
    try {
      const body = options.resolve(pending.id);
      if (!body) throw Error("Saved Mesh source missing or hidden. Show the part and reopen Mesh flow.");
      const fresh = handoff(body);
      setSource(fresh);
      pick(0);
      expand(false);
      enterPreview(false);
      checkSource(pending, fresh);
      setJourney(pending.journey ?? null);
      setComparison(pending.repairComparison ?? null);
      if(pending.repairArchive && pending.repairComparison)setRepairArchive({
        ref:pending.repairArchive,revision:pending.repairComparison.repaired.previewFingerprint,
      });
      if (pending.repairComparison && pending.repairBefore) {
        const {previous,repaired} = pending.repairComparison;
        const before = readComparisonMesh(pending.repairBefore,"Before repair",previous.previewFingerprint,previous.face);
        setRepairSnapshot({before,encoded:pending.repairBefore,revision:repaired.previewFingerprint});
      }
      saveComparisonView(pending.comparisonView);
      setViewer(pending.viewer ?? "guided");
      showDetails(pending.geometryView !== "full" || !pending.journey || (pending.journey.guides?.geometry ?? pending.journey.split.geometry));
      wire(pending.wireframe ?? true);
      pick(pending.face);
      expand(pending.ring);
      enterPreview(pending.preview);
      toggle(pending.overlay ?? true);
      if (pending.draft) setDraft(draftMesh(pending.draft, fresh.name + " · pending edit"));
      resume(pending.step === "geometry" ? false : pending.step);
      inspect(pending.analysis?.probe ?? null);
      analysisCamera.current = pending.analysis?.camera ?? null;
      setAnalysisPose(analysisCamera.current);
      geometryCamera.current = pending.camera;
      meshCamera.current = pending.meshCamera;
      setPose(pending.meshCamera);
      options.back(fresh.id, pending.camera, pending.geometryView ?? "guided");
    } catch (e) {
      warn((e as Error).message);
    }
  }, [pending]);
  useEffect(() => {
    if (inMesh && !options.meshWorkspace) {
      visit(false);
      resume(analyzing ? "analysis" : "mesh");
      analyze(false);
    }
  }, [inMesh, options.meshWorkspace, analyzing]);
  const frame = useMemo<FlowRecord | null>(
    () =>
      !source || !active
        ? null
        : {
            version: 2,
            overlay,
            geometryView: options.geometryView,
            viewer,
            wireframe,
            ...(repairComparison ? { repairComparison } : {}),
            ...(repairMeshes && repairSnapshot?.encoded ? {repairBefore:repairSnapshot.encoded} : {}),
            ...(repairComparison && repairArchive && repairArchive.revision===previewId && !repairSnapshot?.encoded ? {repairArchive:repairArchive.ref} : {}),
            ...(comparisonView && revisionKey && comparisonView.revision === revisionKey + "/" + journey?.id ? {comparisonView} : {}),
            ...(output && previewId
              ? {
                  analysis: {
                    previewId,
                    probe,
                    parent: probe === null ? null : output.parents[probe],
                    station: probe === null ? null : (source.route?.station[output.parents[probe]] ?? null),
                    tube: !!source.route,
                    camera: analysisPose,
                  },
                }
              : {}),
            id: source.id,
            fingerprint: source.fingerprint,
            revision: source.revision,
            face,
            ring,
            preview: !!output,
            step: inMesh ? stage : resuming || "geometry",
            camera: geometryCamera.current,
            meshCamera: pose,
          },
    [
      source,
      active,
      face,
      ring,
      output,
      inMesh,
      resuming,
      pose,
      stage,
      previewId,
      probe,
      analysisPose,
      options.geometryView,
      overlay,
      viewer,
      wireframe,
      repairComparison,
      repairMeshes, repairSnapshot, repairArchive, comparisonView, revisionKey, journey?.id,
    ],
  );
  const record = useMemo(() => frame && run ? saveJourney(frame, run) : frame, [frame, run]);
  function branch(target?: number) {
    if (!record || !source || stale || draft || !run) return;
    try {
      const current = options.resolve(source.id);
      if (!current) throw Error("Missing Geometry source.");
      const next = changeBranch(record, target);
      checkSource(next, handoff(current));
      if (target === undefined) {
        setJourney(next.journey!);
        warn("");
      } else {
        // Release the borrowed slot before resuming the selected recipe.
        restore({ meshFlow: next });
      }
    } catch (error) {
      warn((error as Error).message);
      showDetails(true);
    }
  }
  function travel(direction: -1 | 1) {
    if (!run || draft || stale) return;
    revisit(run.visits.cursor + direction);
  }
  function revisit(cursor: number) {
    if (!run || draft || stale || !Number.isInteger(cursor)) return;
    const step = run.visits.path[cursor];
    if (!step || (step === "analysis" && !output)) return;
    setJourney({ ...run, visits: {path: run.visits.path,cursor} });
    if (step === "geometry" && !inMesh) resume(false);
    else navigate(step);
  }
  function apply(detached: boolean) {
    if (!output || !source || inMesh) return;
    try {
      const body = options.resolve(source.id);
      if (
        !detached &&
        (stale ||
          !body ||
          body.portError ||
          body.revision !== source.revision ||
          meshFingerprint(body.mesh) !== source.fingerprint)
      )
        throw Error("Refresh changed Geometry first.");
      options.apply(source, output, detached, detached ? null : record);
      show(false);
      setSource(null);
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function start(id: string) {
    setJourney(null);
    window.clearTimeout(poseTimer.current);
    setComparison(null);
    setViewer("guided");
    resume(false);
    visit(false);
    toggle(true);
    showDetails(true);
    fitToBody(null);
    wire(true);
    setPose(null);
    pick(0);
    expand(false);
    enterPreview(false);
    show(true);
    warn("");
    try {
      const body = options.resolve(id);
      if (!body) throw Error("Select a visible Geometry object.");
      const next = handoff(body);
      setSource(next);
      geometryCamera.current = options.camera.current;
      meshCamera.current = null;
    } catch (e) {
      setSource(null);
      warn((e as Error).message);
    }
  }
  function continueWith(next: Handoff) {
    setJourney(null);
    setSource(next);
    pick(0);
    expand(false);
    enterPreview(false);
    resume(false);
    warn("");
    setViewer("guided");
    showDetails(true);
    fitToBody(null);
  }
  function refreshDimensions(branch: boolean) {
    if (inMesh || !source || !output || revision?.state !== "changed") return;
    try {
      const body = options.resolve(source.id);
      if (!body) throw Error("Show the original body first.");
      const { next, refined } = refreshPatch(source, body, output, face, ring, probe);
      // Validate before committing a branch. Failure leaves the previous preview intact.
      analyzePreview(next, refined);
      if (branch) options.apply(source, output, true);
      if (run) setJourney(startJourney(next, "geometry"));
      setSource(next);
      setFields(null);
      resume(false);
      warn("");
      noteRefresh(
        (branch ? "Prior preview kept as a separate body. " : "") +
          "Area " +
          fmt(output.metrics.area) +
          " → " +
          fmt(refined.metrics.area) +
          " u². Source triangle " +
          face +
          " retained.",
      );
    } catch (error) {
      warn((error as Error).message);
    }
  }
  const [proposal, propose] = useState<RouteRepairComparison | null>(null);
  useEffect(() => { propose(null); }, [source, replacement, face, probe, ring]);
  function refreshAnalysis(approved?: RouteRepairComparison) {
    if (!source?.route || !replacement) return;
    try {
      const body = options.resolve(replacement);
      if (!body?.route || body.portError) throw Error("Repair both port references first.");
      const next = handoff(body);
      if (next.fingerprint !== body.route.fingerprint)
        throw Error("The new tube has changed. Rebuild its connection.");
      const patch = remapStation(source.route, body.route, face);
      const parent = remapStation(
        source.route,
        body.route,
        probe === null || !output ? face : output.parents[probe],
      );
      const updated = refine(inspectPatch(next.mesh), patch, ring);
      const target = updated.parents.indexOf(parent);
      if (target < 0) throw Error("Pick a new sample.");
      const currentReport = analyzePreview(next, updated);
      const priorProbe = probe ?? output?.parents.indexOf(face) ?? -1;
      const priorReport = output && priorProbe >= 0 ? analyzePreview(source, output, fields) : null;
      const previous = output && priorReport ? routeRepairReading(source, output, priorProbe, priorReport) : null;
      const repaired = routeRepairReading(next, updated, target, currentReport);
      if (run) {
        if (!previous || !repaired || previous.wall !== repaired.wall || previous.region !== repaired.region)
          throw Error("Choose matching wall sections before comparing a repair. Caps have no station.");
        const candidate = { previous, repaired };
        if (!approved || JSON.stringify(candidate) !== JSON.stringify(approved)) {
          propose(candidate);
          warn(approved ? "The repair changed. Review the new stations." : "");
          return;
        }
      }
      const history = previous && priorReport && output && source.route.samples.length <= 2048 ?
        tubeWallProfile(source.route, output.parents, priorReport.mean, previous.wall === "outer" ? "Outer" : "Inner", "historical", null) : null;
      setComparison(previous && repaired ? { previous, repaired,
        ...(history && { previousWall: { x: history.x, values: history.series[0].values } }) } : null);
      let snapshot: MeshSnapshot | undefined;
      setRepairArchive(null);
      setRepairArchiveStatus("");
      if (previous && repaired && output) {
        try {snapshot=captureComparisonMesh(output.mesh);} catch { /* Still show the live pair. */ }
        setRepairSnapshot({before:output.mesh,encoded:snapshot,revision:repaired.previewFingerprint});
      } else setRepairSnapshot(null);
      if (run) setJourney(startJourney(next, "geometry"));
      setSource(next);
      setFields(null);
      resume(false);
      warn("");
      fitToBody(null);
      pick(patch);
      expand(ring);
      setPreview(true);
      inspect(target);
      visit(true);
      analyze(true);
      options.enter();
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function open() {
    if (!source || inMesh || stale) return;
    resume(false);
    fitToBody(null);
    showDetails(viewer === "guided" || (run?.guides?.mesh ?? !!run?.split.mesh));
    if (!resuming) geometryCamera.current = options.camera.current;
    visit(true);
    options.enter();
  }
  function openLinkedTube(target: NonNullable<ReturnType<typeof resolveTubeProfile>>, childFace: number) {
    const parent = target.parents[childFace];
    if (target.source.route?.station[parent] == null) return;
    if (revisionKey === target.revisionKey) {
      navigate("analysis");
      choose(childFace);
      return;
    }
    start(target.source.id);
    pick(target.recipe.face);
    expand(target.recipe.ring);
    setPreview(true);
    inspect(childFace);
    visit(true);
    analyze(true);
    options.enter();
  }
  function back() {
    if (!inMesh) return;
    analyze(false);
    visit(false);
    resume(false);
    setAnalysisPose(analysisCamera.current);
    setPose(meshCamera.current);
    showDetails(options.geometryView !== "full" || !run || (run.guides?.geometry ?? run.split.geometry));
    toggle(true);
    if (source) options.back(source.id, geometryCamera.current, options.geometryView);
  }
  function close() {
    if (inMesh) back();
    show(false);
    setDraft(null);
    setSource(null);
  }
  return {
    run, setJourney, split, branch, travel, attributeChange,
    revisit, inspectConstruction: options.inspectConstruction,
    compare, comparisonScope, comparing: !!comparisonScope && comparisonKey === comparisonScope,
    geometryView: options.geometryView,
    publishProfile: options.publishProfile,
    openProfileStation: options.openProfileStation,
    repairComparison,
    repairMeshes, comparisonView, saveComparisonView, importRepairArchive, repairArchiveStatus,
    exportRepairArchive: () => {
      if (!repairMeshes) return;
      try {
        const bytes=repairArchiveBytes(repairMeshes.before);
        downloadStudyBlob(new Blob([bytes as Uint8Array<ArrayBuffer>],{type:"application/octet-stream"}),"historical-mesh.math3d-repair");
      }catch(error){setRepairArchiveStatus((error as Error).message);}
    },
    revisionKey,
    openLinkedTube,
    draft,
    setDraft,
    viewer,
    setViewer,
    input,
    selected,
    stage,
    navigate,
    analysis,
    setFields,
    analysisCamera,
    rememberAnalysis,
    analysisPose,
    fit,
    reframe,
    focusSection,
    details,
    showDetails,
    stale,
    revision,
    liveRevision: live?.revision,
    refreshDimensions,
    refreshNote,
    replacement,
    continueWith,
    proposal, propose, refreshAnalysis,
    apply,
    record,
    restore,
    resuming,
    overlay,
    toggle,
    wireframe,
    wire,
    face,
    ring,
    expand,
    choose,
    probe,
    data,
    output,
    enterPreview,
    preview,
    marked,
    problem: attempt?.error,
    source,
    active,
    inMesh,
    warning,
    start,
    open,
    back,
    close,
    remember,
    meshCamera,
    geometryCamera,
  };
}
type Flow = ReturnType<typeof useMeshFlow>;
function Summary({ source }: { source: Handoff }) {
  const { metrics: m } = source;
  return (
    <div data-testid="flow-summary">
      <strong>
        {source.name} · revision {source.revision}
      </strong>
      <p>
        {m.vertices} vertices · {m.faces} triangles
      </p>
      {m.bounds && (
        <div>
          Bounds in u<br />
          {m.bounds.min.map(fmt).join(", ")} → {m.bounds.max.map(fmt).join(", ")}
        </div>
      )}
      <p>
        Area {fmt(m.area)} u²
        <br />
        {m.signed === null ? "Volume unavailable" : "Signed volume " + fmt(m.signed) + " u³"}
      </p>
    </div>
  );
}
function Patch({ flow }: { flow: Flow }) {
  const { data, output, face, ring, choose, probe } = flow;
  if (!data) return null;
  const d = output?.inspection ?? data;
  return (
    <div data-testid="flow-patch">
      <div className="flow-inspection">
        <b>
          {d.components} component{d.components === 1 ? "" : "s"} · {d.boundary} boundary edges
        </b>
        <div>
          {d.winding} winding conflicts · {d.nonmanifold} non-manifold edges · {d.degenerate} degenerate
        </div>
        <span title="4√3 × area divided by the sum of squared edge lengths. Equilateral is 1.">
          Minimum quality {fmt(d.worst)} / 1
        </span>
      </div>
      {output ? (
        <>
          <div data-testid="flow-delta">
            <strong>Refinement preview</strong>
            <p>
              {flow.source!.metrics.faces} → {output.metrics.faces} triangles
              <br />
              {flow.source!.metrics.vertices} → {output.metrics.vertices} vertices
              <br />
              Area {fmt(output.metrics.area)} u²
              <br />
              {output.metrics.signed === null
                ? "Volume unavailable"
                : "Signed volume " + fmt(output.metrics.signed) + " u³"}
            </p>
            <small>Exact display seams share physical edges. Pick a child to trace its source.</small>
            {probe !== null && (
              <div>
                Triangle {probe} → source {output.parents[probe]}
              </div>
            )}
          </div>
          <button onClick={() => flow.enterPreview(false)}>Cancel refinement</button>
        </>
      ) : (
        <>
          <p>Click a triangle on the mesh or choose its ID.</p>
          <label>
            Source triangle{" "}
            <input
              type="number"
              min={0}
              max={data.faces.length - 1}
              value={face}
              onChange={(e) => choose(e.target.valueAsNumber)}
            />
          </label>
          <label>
            <input type="checkbox" checked={ring} onChange={(e) => flow.expand(e.target.checked)} /> Include
            edge neighbors
          </label>
          {flow.problem && <div role="alert">{flow.problem}</div>}
        </>
      )}
    </div>
  );
}
function WallPlot({ flow }: { flow: Flow }) {
  const [wallChoice, setWall] = useState<"Inner" | "Outer" | null>(null);
  const [error, setError] = useState("");
  const report = flow.analysis?.report, route = report?.comparison?.route;
  const pickedFace = flow.probe ?? report?.worst;
  const picked = route && flow.output && pickedFace !== undefined
    ? routeWallStation(route, flow.output.parents[pickedFace]) : null;
  const wall = wallChoice ?? picked?.wall ?? "Outer";
  const station = picked?.index ?? null;
  const profile = useMemo(() => report && route && flow.output && flow.revisionKey ?
    tubeWallProfile(route, flow.output.parents, report.mean, wall, flow.revisionKey, null) : null,
  [flow.output, flow.revisionKey, report, route, wall]);
  if (!profile || !flow.publishProfile) return null;
  const comparison = flow.repairComparison;
  const repairWall = comparison?.repaired.wall === "inner" ? "Inner" : "Outer";
  const recipe = { face: flow.face, ring: flow.ring };
  return <section data-testid="route-profile">
    <label>Wall <select value={wall} onChange={e => setWall(e.target.value as "Inner" | "Outer")}>
      <option>Outer</option><option>Inner</option>
    </select></label>
    <ProfilePlot label="Peak curvature station" profile={profile} index={station} onPick={i => {
      const face = profile.locations[i];
      setError(face == null ? "No valid curvature on this wall at the selected station." : "");
      if (face != null) flow.choose(face);
    }} />
    <small>Section midpoints along the route. Dots show exact centerline curvature on each interval.
      The line connects sampled wall peaks. Missing values stay blank.</small>
    <button type="button" onClick={() => {
      try { flow.publishProfile!({ ...profile, initial: station, tubeStudy: recipe }); }
      catch (e) { setError((e as Error).message); }
    }}>Plot section profile in Graph</button>
    {picked && flow.openProfileStation && flow.output && route && report && <button type="button" onClick={() => {
      const current = picked.wall === wall ? profile
        : tubeWallProfile(route, flow.output!.parents, report.mean, picked.wall, profile.revisionKey, picked.index);
      if (current.locations[picked.index] == null) {
        setError(`No sampled curvature is available at this ${picked.wall.toLowerCase()} wall station.`);
        return;
      }
      const opened = flow.openProfileStation!({ ...current, initial: picked.index, tubeStudy: recipe }, picked.index);
      setError(opened ? "" : `Plot the ${picked.wall.toLowerCase()} wall profile to link this station in Graph.`);
    }}>Show station in Graph</button>}
    {picked && <small>The Graph row represents the sampled peak face on the selected triangle's {picked.wall.toLowerCase()} wall and station.</small>}
    {comparison?.previousWall && flow.output && route && report && <button type="button" onClick={() => {
      try {
        const history = comparison.previousWall!;
        const current = tubeWallProfile(route, flow.output!.parents, report.mean, repairWall, profile.revisionKey,
          picked?.wall === repairWall ? picked.index : comparison.repaired.station);
        const previous = comparison.previous;
        const before = { axis: current.axis, unit: current.unit, x: history.x,
          source: { sourceId: previous.id, revision: previous.revision, fingerprint: previous.fingerprint,
            previewFingerprint: previous.previewFingerprint },
          series: [{ label: `${repairWall} wall before repair · r${previous.revision}`, color: "#a5532a", values: history.values }] };
        setWall(repairWall);
        flow.publishProfile!({ ...current, tubeStudy: recipe,
          series: [{ ...current.series[0], label: `${repairWall} wall repaired · r${comparison.repaired.revision}` }] }, before);
      } catch (e) { setError((e as Error).message); }
    }}>Compare repaired wall in Graph</button>}
    {error && <div role="status">{error}</div>}
  </section>;
}

function RepairComparison({ comparison }: { comparison: RouteRepairComparison }) {
  const { previous, repaired } = comparison;
  const matched = previous.distance / previous.length === repaired.distance / repaired.length;
  const rows = [
    ["Source face", previous.parent, repaired.parent, null],
    ["Minimum angle (°)", previous.minimumAngle ?? null, repaired.minimumAngle ?? null,
      matched && previous.minimumAngle != null && repaired.minimumAngle != null ? repaired.minimumAngle - previous.minimumAngle : null],
    ["Physical s (u)", previous.distance, repaired.distance, repaired.distance - previous.distance],
    ["Relative station (%)", 100 * previous.distance / previous.length, 100 * repaired.distance / repaired.length,
      100 * (repaired.distance / repaired.length - previous.distance / previous.length)],
    ["Length (u)", previous.length, repaired.length, repaired.length - previous.length],
    ["Centerline κ (u⁻¹)", previous.curvature, repaired.curvature, matched ? repaired.curvature - previous.curvature : null],
    ["Face |H| (u⁻¹)", previous.mean, repaired.mean, !matched || previous.mean === null || repaired.mean === null ? null : repaired.mean - previous.mean],
  ] as const;
  return <section data-testid="route-repair-comparison" aria-label="Repair comparison">
    <h3>Repair comparison</h3>
    <p>Matched {repaired.wall} wall · {repaired.region}. Stations were paired by normalized distance within the same region.</p>
    {!matched && <p>Curvature differences are withheld at unequal relative stations.</p>}
    <table><thead><tr><th scope="col">Measure</th><th scope="col" title={previous.id}>Before repair · r{previous.revision}</th>
      <th scope="col" title={repaired.id}>Repaired · r{repaired.revision}</th><th scope="col">Change</th></tr></thead>
      <tbody>{rows.map(([label, before, after, change]) => <tr key={label}>
        <th scope="row">{label}</th><td>{before === null ? "—" : fmt(before)}</td>
        <td>{after === null ? "—" : fmt(after)}</td><td>{change === null ? "—" : fmt(change)}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}
function FaceEvidence({ flow }: { flow: Flow }) {
  const [error, setError] = useState("");
  const latest = useRef(flow);
  latest.current = flow;
  useEffect(() => () => { latest.current = { ...latest.current, stale: true }; }, []);
  const { record, analysis, revisionKey, probe } = flow;
  if (!record || !analysis?.report || !revisionKey || probe === null) return null;
  function publish(field: Field) {
    if (!analysis?.report || !revisionKey || probe === null || !flow.publishProfile) return;
    try {
      const profile = faceProfile(analysis.report, field, revisionKey, probe);
      if (profile.locations[probe] === null) throw Error("This face has no qualified sample. Choose another triangle.");
      if (!flow.openProfileStation?.(profile, probe)) flow.publishProfile(profile);
      setError("");
    } catch (e) { setError((e as Error).message); }
  }
  return <section aria-label="Face evidence">
    <strong>Graph by centroid x (u)</strong>
    <p>Each point represents one triangle. Faces at the same x keep separate rows.</p>
    <button onClick={() => publish("angle")}>Open angles in Graph</button>
    <button onClick={() => publish("curvature")}>Open curvature in Graph</button>
    <button onClick={() => {
      try {
        planeDownload("journey-face.json", journeyReading(record, analysis.report!, analysis.elapsedMs!));
        setError("");
      } catch (e) { setError((e as Error).message); }
    }}>Export face report</button>
    <button onClick={() => {
      try {
        const file = faceWorkbook(record, analysis.report!, analysis.elapsedMs!);
        planeDownload("journey-face.math3d", JSON.stringify(file, null, 2));
        setError("");
      } catch (e) { setError((e as Error).message); }
    }}>Export Workbook snapshot</button>
    <label>Replay Workbook or face report <input type="file" accept=".math3d,.json" onChange={async event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      try {
        if (file.size > 4_000_000) throw Error("Choose a face Workbook under 4 MB.");
        const raw = JSON.parse(await file.text());
        const current = latest.current;
        if (!current.source || current.stale || current.draft || current.revisionKey !== revisionKey) throw Error("Source changed during import.");
        if (raw?.schema === "math3d.study-report/v1" && current.record) {
          current.choose(replayFaceReport(raw,current.record,current.source));
          setError("");
        } else {
          const frame = replayFaceWorkbook(raw,current.source);
          current.restore({meshFlow:frame});
        }
      } catch (e) { setError((e as Error).message); }
    }}/></label>
    {error && <p role="alert">{error}</p>}
  </section>;
}
function Analysis({ flow }: { flow: Flow }) {
  const report = flow.analysis?.report,
    output = flow.output;
  if (!report || !output || flow.stale)
    return <div role="alert">{flow.analysis?.error ?? "Refresh the preview in Geometry."}</div>;
  const { quality, refs, worst } = report,
    i = flow.probe ?? worst,
    fields = quality.fields.face;
  const c = report.comparison,
    station = c?.byFace[i],
    sample = station != null ? c?.route.samples[station] : null;
  const curvature = (face: number) =>
    report.mean[face] == null ? "unavailable" : fmt(report.mean[face]!) + " u⁻¹";
  return (
    <div data-testid="flow-analysis">
      <strong>Mesh analysis · {flow.source!.name}</strong>
      <div data-testid="analysis-origin">
        {report.fromWorkspace ? "Full workspace results" : "Guided calculation"}
      </div>
      <p title={refs.preview}>
        Revision {refs.revision} · {quality.faceCount} triangles
        <br />
        {quality.vertexCount} display vertices · {output.inspection.boundary} physical boundary edges
      </p>
      <div className="flow-inspection">
        <strong>Refined surface</strong>
        <div>Area {fmt(output.metrics.area)} u²</div>
        <div>
          {output.metrics.signed === null
            ? "Volume unavailable"
            : "Signed volume " + fmt(output.metrics.signed) + " u³"}
        </div>
        <details>
          <summary>Bounds in u</summary>
          {output.metrics.bounds?.min.map(fmt).join(", ")} → {output.metrics.bounds?.max.map(fmt).join(", ")}
        </details>
      </div>
      <label>
        Inspect triangle{" "}
        <input
          type="number"
          min={0}
          max={quality.faceCount - 1}
          value={i}
          onChange={(e) => flow.choose(e.target.valueAsNumber)}
        />
      </label>
      <div data-testid="analysis-parent">
        Triangle {i} → source {output.parents[i]}
      </div>
      <div>Minimum angle {fmt(fields.minimumAngleDeg[i])}°</div>
      <div>Aspect ratio {fmt(fields.aspectRatio[i])}</div>
      <div title="Mean of absolute discrete mean curvature at the three valid vertices. Boundary samples are excluded.">
        Surface |H| · {curvature(i)}
      </div>
      <div className="analysis-actions">
        <button onClick={() => flow.choose(worst)}>Find smallest angle</button>
        {report.peak !== null && <button onClick={() => flow.choose(report.peak!)}>Peak |H|</button>}
      </div>
      {flow.run && <FaceEvidence flow={flow} />}
      {c && (
        <section data-testid="route-analysis">
          <strong>Tube sections</strong>
          <div className="analysis-actions">
            {(
              [
                ["Straight", c.straight],
                ["Bend", c.bend],
              ] as const
            ).map(
              ([name, j]) =>
                j >= 0 && (
                  <button key={name} onClick={() => flow.choose(j)}>
                    {name}
                    <br />
                    <small>{curvature(j)}</small>
                  </button>
                ),
            )}
          </div>
          <small>Highest sampled surface |H| in each region</small>
          <div className="flow-inspection" data-testid="route-station">
            {sample ? (
              <>
                <strong>
                  {sample.bend ? "Bend" : "Straight"} · s = {fmt(sample.s)} u
                </strong>
                <div>Centerline κ = {fmt(sample.kappa)} u⁻¹</div>
                <div>
                  Station interval {fmt(sample.start)} – {fmt(sample.end)} u
                </div>
              </>
            ) : (
              <strong>End cap · no wall interval</strong>
            )}
            <input
              type="range"
              aria-label="Tube section"
              min={0}
              max={c.best.length - 1}
              value={station ?? 0}
              onChange={(e) => flow.choose(c.best[e.target.valueAsNumber])}
            />
          </div>
          {sample && <button onClick={flow.focusSection}>Focus section</button>}
          <WallPlot flow={flow} />
          {flow.repairComparison && <RepairComparison comparison={flow.repairComparison} />}
          <div>Section area {fmt(c.route.area)} u²</div>
          <div>Length {fmt(c.route.length)} u</div>
          <div>Ideal ∫ A ds = {fmt(c.route.ideal)} u³</div>
          <div>Mesh − ideal {c.error === null ? "unavailable" : fmt(c.error) + " u³"}</div>
          <small>Subdivision preserves the flat faces. The bend still uses chords.</small>
        </section>
      )}
    </div>
  );
}
function JourneyBar({ flow }: { flow: Flow }) {
  const geometry = React.useContext(GeometryView);
  const { stage, run, inMesh, resuming, draft, stale, output } = flow;
  const root = useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    const parent = root.current?.parentElement?.parentElement;
    if (!parent || !run) return;
    parent.style.setProperty("--journey-width", run.width + "px");
    return () => { parent.style.removeProperty("--journey-width"); };
  }, [run?.width]);
  React.useLayoutEffect(() => { root.current?.focus({ preventScroll: true }); }, [stage]);
  if (!run) return null;
  const viewer = inMesh ? flow.viewer : flow.geometryView;
  const mode: Presentation = flow.split ? "split" : viewer === "guided" ? "guided" : flow.details ? "full" : "native";
  const present = (next: Presentation) => {
    const owner = next === "guided" ? "guided" : "full";
    const workspace = inMesh ? "mesh" : "geometry";
    flow.setJourney({ ...run, split: { ...run.split, [workspace]: next === "split" },
      guides: { ...(run.guides ?? run.split), [workspace]: next !== "native" } });
    if (inMesh) flow.setViewer(owner);
    else if (owner !== flow.geometryView) geometry?.select(owner);
    flow.showDetails(next !== "native");
  };
  const canTravel = (direction: number) => {
    const next = run.visits.path[run.visits.cursor + direction];
    return next && !draft && !stale && (next !== "analysis" || !!output);
  };
  const action = !inMesh ? resuming || "mesh" : !output ? "preview" : stage === "analysis" ? "geometry" : "analysis";
  const title = action === "preview" ? "Preview refinement" : action === "geometry" ? "Compare in Geometry" :
    (resuming ? "Resume " : "Next · ") + (action === "mesh" ? "Mesh" : "Analysis");
  return <nav ref={root} tabIndex={-1} aria-label="Native Journey">
    <button disabled={!canTravel(-1)} onClick={() => flow.travel(-1)}>Back</button>
    <button disabled={!canTravel(1)} onClick={() => flow.travel(1)}>Forward</button>
    <strong role="status">{flowSteps.findIndex(s => s.id === stage) + 1}/3 · {stage}{stale ? " · stale" : ""}</strong>
    <div className="flow-modes" role="group" aria-label="Journey presentation">
      {(["guided", "full", "native", "split"] as const).map(m =>
        <button key={m} disabled={!!draft || stale} aria-pressed={mode === m} onClick={() => present(m)}>
          {m[0].toUpperCase() + m.slice(1)}
        </button>)}
    </div>
    <button aria-expanded={flow.details} onClick={() => {
      if (mode === "guided") flow.showDetails(!flow.details);
      else if (flow.details) present("native");
      else present(flow.split ? "split" : "full");
    }}>
      {flow.details ? "Focus viewer" : "Guide"}
    </button>
    <button className="flow-next" data-testid="flow-next" disabled={stale && !inMesh}
      onClick={() => stale ? flow.back() : action === "preview" ? flow.enterPreview(true) : flow.navigate(action)}>
      {stale && inMesh ? "Review in Geometry" : title}
    </button>
    <button disabled={!!draft} onClick={flow.close}>Exit</button>
    {flow.comparisonScope && !draft && <button aria-pressed={flow.comparing}
      onClick={() => flow.compare(flow.comparing ? null : flow.comparisonScope)}>Compare meshes</button>}
  </nav>;
}

function JourneyPanel({ flow }: { flow: Flow }) {
  const { run, stale, source, draft, stage, output } = flow;
  const [comparisonBranch, selectBranch] = useState<number | null>(null);
  const parked = run?.parked.find(b=>b.id===comparisonBranch);
  const prior = useMemo(() => {
    if (!parked?.frame.preview || !flow.data || !source || stale || !output) return null;
    try {
      checkSource(parked.frame,source);
      return refine(flow.data,parked.frame.face,parked.frame.ring);
    } catch { return null; }
  },[parked,flow.data,source,stale,output]);
  if (!run || !source) return null;
  return <section aria-label="Journey progress" className="journey-progress">
    <strong>Body analysis · Branch {run.id}</strong>
    <details><summary>Journey history</summary><ol>{run.visits.path.map((step,i)=>
      <li key={i}><button disabled={i===run.visits.cursor || stale || !!draft || (step==="analysis" && !output)}
        onClick={()=>flow.revisit(i)}>{i+1}. {step}</button></li>)}</ol>
      {run.parked.map(b=><p key={b.id}>Branch {b.id} · {b.frame.step} · patch {b.frame.face} · revision {b.frame.revision}</p>)}
    </details>
    {!flow.inMesh && flow.inspectConstruction && <div>
      <button onClick={()=>flow.inspectConstruction!(source.id,false)}>Construction dependencies</button>
      <button onClick={()=>flow.inspectConstruction!(source.id,true)}>Review affected objects</button>
    </div>}
    <ol>
      {refinementJourney.steps.map(({ id, label }) => {
        const blocked = id === "analysis" && !output;
        return <li key={id} aria-current={stage === id ? "step" : undefined}>
          <button disabled={blocked || !!draft || (stale && id !== "geometry")} onClick={() => flow.navigate(id)}>{label}</button>
          {blocked ? "Preview a patch first" : stage === id ? "Current" : stale ? "Stale" :
            id === "geometry" ? "Source ready" : id === "mesh" && output ? "Preview ready" : ""}
        </li>;
      })}
    </ol>
    <p>{stage === "geometry" ? "Check dimensions in world units. Compare the preview here before applying a copy." :
      stage === "mesh" ? "Select a triangle. Refinement splits its edges and preserves adjacent seams." :
      "Inspect a child triangle or select a field sample to trace its parent."}</p>
    {flow.split && <label className="journey-size">Guide width · {run.width} px
      <input type="range" min={280} max={440} step={8} value={run.width}
        onChange={e => flow.setJourney({ ...run, width: e.target.valueAsNumber })} />
    </label>}
    {flow.inMesh && <button onClick={flow.reframe}>Fit body</button>}
    <button disabled={!!draft || stale || run.parked.length >= 3} onClick={() => flow.branch()}>Fork branch</button>
    {run.parked.map(b => <button disabled={!!draft || stale} key={b.id} onClick={() => flow.branch(b.id)}>
      Restore branch {b.id} · {b.frame.step} · face {b.frame.face}
    </button>)}
    {!!output && run.parked.some(b=>b.frame.preview) && <label>Compare branch <select
      value={comparisonBranch ?? ""} onChange={e=>selectBranch(e.target.value ? Number(e.target.value) : null)}>
      <option value="">Choose checkpoint</option>
      {run.parked.filter(b=>b.frame.preview).map(b=><option key={b.id} value={b.id}>Branch {b.id}</option>)}
    </select></label>}
    {prior && output && <p role="status">Branch {comparisonBranch} → {run.id} · faces {prior.metrics.faces} → {output.metrics.faces}
      {" · area Δ "}{fmt(output.metrics.area-prior.metrics.area)} u² · worst shape Δ {fmt(output.inspection.worst-prior.inspection.worst)}</p>}
    {!!run.parked.length && <small>Restore returns to Geometry. Resume the saved step from there.</small>}
  </section>;
}

type NativeTools = { changed: boolean; keep: () => void; faces: number; error: string };
export function MeshFlowControls({ flow, native }: { flow: Flow; native?: NativeTools }) {
  const { source, inMesh, run } = flow;
  return (
    <div
      className={"body-flow" + (native ? " native-flow" : "")}
      data-journey={run ? "active" : undefined}
      data-docked={!!flow.split && flow.details && !native?.changed}
      data-testid="mesh-flow"
      data-step={flow.stage}
      data-viewer={inMesh ? flow.viewer : flow.geometryView}
    >
      {native?.changed ? (
        <nav aria-label="Resolve Mesh edits" data-testid="mesh-edit-choice">
          <strong>Mesh changed · {native.faces} triangles</strong>
          <small>
            {native.error || "Keep a separate Geometry body and start a fresh patch, or undo in Mesh."}
          </small>
          <button className="flow-next" disabled={!native.faces} onClick={native.keep}>
            Continue with copy
          </button>
          <button
            onClick={() => {
              flow.showDetails(true);
              flow.setViewer("guided");
            }}
          >
            Discard Mesh edits
          </button>
        </nav>
      ) : (
        run ? <JourneyBar flow={flow} /> :
        <nav aria-label="Object workflow">
          {source && !flow.stale && !flow.draft && !flow.resuming &&
            <button type="button" onClick={() => {
              flow.setJourney(startJourney(source, flow.stage));
              flow.showDetails(true);
            }}>Start Journey</button>}
          {flowSteps.map(({ id, label }, i) => (
            <React.Fragment key={id}>
              {i > 0 && <span aria-hidden="true">→</span>}
              <button
                aria-current={flow.stage === id ? "step" : undefined}
                disabled={id !== "geometry" && (!source || flow.stale || (id === "analysis" && !flow.output))}
                title={id === "analysis" && !flow.output ? "Preview a refinement in Mesh first." : undefined}
                onClick={() => flow.navigate(id)}
              >
                {label}
              </button>
            </React.Fragment>
          ))}
          <small>{source?.name}</small>
          {flow.stale && <strong className="flow-stale">Stale</strong>}
          {!inMesh && <GeometryViewerChoice />}
          {inMesh && (
            <div role="group" aria-label="Study viewer" className="flow-modes">
              {(["guided", "full"] as const).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={flow.viewer === mode}
                  onClick={() => {
                    flow.setViewer(mode);
                    flow.showDetails(mode === "guided");
                  }}
                >
                  {mode === "full" ? "Full workspace" : "Guided"}
                </button>
              ))}
            </div>
          )}
          {native && flow.stage === "analysis" && (
            <small data-testid="flow-native-results">
              {flow.analysis?.report?.fromWorkspace ? "Results synced" : "Using guided results"}
            </small>
          )}
          {inMesh && <button onClick={flow.reframe}>Fit</button>}
          <button aria-expanded={flow.details} onClick={() => flow.showDetails(!flow.details)}>
            Details
          </button>
          <button
            className="flow-next"
            data-testid="flow-next"
            disabled={!source || (!inMesh && flow.stale)}
            onClick={
              inMesh
                ? flow.output
                  ? flow.back
                  : () => flow.enterPreview(true)
                : () => flow.navigate(flow.resuming || "mesh")
            }
          >
            {inMesh
              ? flow.output
                ? "Compare in Geometry"
                : "Preview refinement"
              : flow.draft
                ? "Resume Mesh edits"
                : flow.resuming
                  ? flow.resuming === "analysis"
                    ? "Resume Analysis"
                    : "Resume in Mesh"
                  : flow.output
                    ? "Return to Mesh"
                    : "Open in Mesh"}{" "}
            →
          </button>
          <button aria-label="Close workflow" disabled={!!flow.draft} onClick={flow.close}>
            ×
          </button>
        </nav>
      )}
      <aside hidden={!flow.details || native?.changed}>
        {run && <JourneyPanel flow={flow} />}
        {flow.warning && <div role="alert">{flow.warning}</div>}
        {source && flow.stage !== "analysis" && <Summary source={source} />}
        {source && flow.stale && (
          <div role="alert">
            <div data-testid="flow-revision">
              {flow.attributeChange ? "Source attributes changed." : flow.revision?.reason}{" "}
              {flow.liveRevision !== undefined && (
                <>
                  Revision {source.revision} → {flow.liveRevision}.{" "}
                </>
              )}
              {flow.output ? "Mesh and Analysis are stale." : "The saved face selection is stale."}
            </div>
            {!inMesh && (
              <>
                {flow.output && (
                  <button onClick={() => flow.apply(true)}>Keep preview as separate branch</button>
                )}
                {flow.output && flow.revision?.state === "changed" && !source.route && (
                  <>
                    <button onClick={() => flow.refreshDimensions(false)}>Refresh same patch</button>
                    <button onClick={() => flow.refreshDimensions(true)}>Keep branch and refresh</button>
                  </>
                )}
                {flow.replacement ? (
                  run && flow.proposal ? <section aria-label="Review station mapping">
                    <p>The nearest relative station is a proposed match. Accepting starts a new run for the repaired body.
                      Save the prior Project first to keep its branches.</p>
                    <RepairComparison comparison={flow.proposal} />
                    <button onClick={() => flow.refreshAnalysis(flow.proposal!)}>Accept repaired station</button>
                    <button onClick={() => flow.propose(null)}>Cancel comparison</button>
                  </section> : <button data-testid="refresh-analysis" onClick={() => flow.refreshAnalysis()}>
                    {run ? "Review repaired tube" : "Refresh on repaired tube"}
                  </button>
                ) : (
                  <button disabled={flow.revision?.state === "missing"} onClick={() => flow.start(source.id)}>
                    Refresh and reset patch
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {inMesh && !(run && native) && (
          <label>
            <input type="checkbox" checked={flow.wireframe} onChange={(e) => flow.wire(e.target.checked)} />{" "}
            Wireframe
          </label>
        )}
        {inMesh && !flow.stale && (flow.stage === "analysis" ? <Analysis flow={flow} /> : <Patch flow={flow} />)}
        {!inMesh && flow.draft && (
          <div role="status" data-testid="flow-pending-edit">
            The Mesh workspace has unapplied edits. Resume to keep a copy or discard them.
            <button onClick={() => flow.setDraft(null)}>Discard Mesh edits</button>
          </div>
        )}
        {!inMesh && !flow.draft && flow.output && !flow.stale && (
          <div data-testid="flow-compare">
            <strong>Refined patch · {flow.output.metrics.faces} triangles</strong>
            <div data-testid="flow-lineage">
              Geometry r{source?.revision} → triangle {flow.face} → Mesh · {flow.output.metrics.vertices}{" "}
              vertices
            </div>
            {flow.refreshNote && <p role="status">{flow.refreshNote}</p>}
            <label>
              <input type="checkbox" checked={flow.overlay} onChange={(e) => flow.toggle(e.target.checked)} />{" "}
              Show refined edges
            </label>
            <button onClick={() => flow.apply(false)}>Apply linked copy</button>
            <button onClick={() => flow.enterPreview(false)}>Discard preview</button>
            <small>
              Apply adds a separate editable body. The original stays in place. Undo removes the copy.
            </small>
          </div>
        )}
      </aside>
    </div>
  );
}
export function MeshFlowViewer({ flow }: { flow: Flow }) {
  const { source, geometryCamera } = flow;
  const analysis = flow.stage === "analysis";
  const meshCamera = analysis ? flow.analysisCamera : flow.meshCamera;
  const mesh = useMemo(
    () =>
      source
        ? {
            ...(flow.output?.mesh ?? source.mesh),
            id: "study-" + source.fingerprint,
            color: 0x16877c,
            flatShading: true,
          }
        : null,
    [source, flow.output],
  );
  const host = useRef<HTMLDivElement>(null);
  const hasSavedView = useRef(!!meshCamera.current);
  const initialCamera = useRef(
    meshCamera.current ??
      (analysis ? flow.meshCamera.current : null) ??
      (source ? compatibleCamera(source, geometryCamera.current) : null),
  );
  React.useLayoutEffect(() => {
    const b = source?.metrics.bounds,
      cam = initialCamera.current,
      el = host.current;
    if (!b || !el || !el.clientHeight) return;
    if (!cam) {
      flow.reframe();
      return;
    }
    const { position: p, target: t } = cam;
    const distance = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
    const [x, y, z] = b.min.map((a, i) => (a + b.max[i]) / 2);
    const radius = Math.hypot(...b.min.map((a, i) => b.max[i] - a)) / 2;
    const span = distance * Math.sin((35 * Math.PI) / 360) * Math.min(1, el.clientWidth / el.clientHeight);
    if (!hasSavedView.current && Math.hypot(x - t.x, y - t.y, z - t.z) + radius > span * 0.9) flow.reframe();
  }, []);
  if (!source || !mesh) return null;
  const view = analysis ? flow.analysisPose : null;
  const distance = view
    ? Math.hypot(
        view.position.x - view.target.x,
        view.position.y - view.target.y,
        view.position.z - view.target.z,
      )
    : undefined;
  return (
    <div
      ref={host}
      className="body-flow-viewer"
      data-camera-distance={distance}
      data-testid="surface-primary-viewer"
    >
      <SurfaceViewer
        surfaceId="surface_mesh"
        surfaceMeshOverride={mesh}
        colorMode="solid"
        showOverlayControls={false}
        wireframe={flow.wireframe}
        inspectEnabled
        onInspectPick={(info) => {
          if (info.faceIndex !== undefined) flow.choose(info.faceIndex);
        }}
        overlayPolylineGroups={flow.marked}
        isCameraLeader
        onCameraSync={analysis ? flow.rememberAnalysis : flow.remember}
        preserveInitialFraming
        cameraFitCommand={flow.fit}
        cameraOverride={initialCamera.current}
        cameraOverrideToken={1}
      />
      <MeshFlowControls flow={flow} />
    </div>
  );
}
