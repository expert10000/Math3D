import { useState, type RefObject } from "react";
import { downloadStudyBlob } from "../projects/studyComparisonExport";
import { ExperimentEditor } from "./ExperimentEditor";
import { ExperimentRunner } from "./ExperimentRunner";
import { PublicExperimentGallery, PublishWorksheet, ShareExperiment } from "./PublicExperimentGallery";
import { requestedExperiment, requestedPublicGallery, type PublicExperimentSummary } from "./publicExperimentClient";
import {
  MAX_EXPERIMENT_FILE_BYTES, initialExperimentValues, newExperiment, qualifyExperimentScene, readExperiment, readExperimentFile,
  type ControlValues, type Experiment, type ExperimentScene, type ScientificSourceGeneration,
} from "@math3d/core";
import { experimentTemplates } from "./experimentTemplates";
import "./mathExperiments.css";

const EXPERIMENT_STORAGE_KEY = "math3d.experiments.v1";
type Saved = { id: string; experiment: Experiment };
export type OpenExperiment = { experiment: Experiment; values: ControlValues; savedId?: string; publication?: PublicExperimentSummary };

function readLibrary(): Saved[] {
  try {
    const records: unknown = JSON.parse(localStorage.getItem(EXPERIMENT_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(records)) return [];
    return records.slice(0, 40).flatMap(entry => {
      try {
        return typeof entry?.id === "string" ? [{ id: entry.id, experiment: readExperiment(entry.experiment) }] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

function download(content: string, type: string, filename: string) {
  downloadStudyBlob(new Blob([content], { type }), filename);
}

const filename = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "experiment";
const downloadExperiment = (experiment: Experiment) =>
  download(JSON.stringify(experiment, null, 2), "application/json", `${filename(experiment.title)}.math3d-experiment.json`);
const csv = (rows: (string | number | null)[][]) => rows.map(row => row.map(value => {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}).join(",")).join("\r\n");

export function MathExperimentGallery({ scenes, activeSource, onOpenScene, resume }: {
  scenes: readonly ExperimentScene[];
  activeSource?: ScientificSourceGeneration;
  onOpenScene(scene: ExperimentScene): void;
  resume: RefObject<OpenExperiment | null>;
}) {
  const [library, setLibrary] = useState(readLibrary);
  const [active, setActive] = useState(() => resume.current);
  const [draft, setDraft] = useState<Experiment | null>(null);
  const [query, setQuery] = useState("");
  const [publicGallery, setPublicGallery] = useState(requestedPublicGallery);
  const [publicId, setPublicId] = useState(requestedExperiment);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [runnerId, setRunnerId] = useState(0);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  function setCurrent(next: OpenExperiment | null) {
    resume.current = next;
    setActive(next);
  }

  function open(experiment: Experiment, savedId?: string, values = initialExperimentValues(experiment), publication?: PublicExperimentSummary) {
    setCurrent({ experiment, values, savedId, publication });
    setDraft(null);
    setRunnerId(value => value + 1);
    setMessage(null);
    setConfirmRemoval(false);
  }

  function save() {
    try {
      if (!draft) return;
      const experiment = readExperiment(draft);
      const id = active?.savedId ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join("-");
      const updated = [{ id, experiment }, ...library.filter(entry => entry.id !== id)];
      if (updated.length > 40) throw new RangeError("The local Gallery is full. Download an experiment and remove its local copy to make space.");
      localStorage.setItem(EXPERIMENT_STORAGE_KEY, JSON.stringify(updated));
      setLibrary(updated);
      open(experiment, id);
      setMessage({ text: "Saved in your Gallery." });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
    }
  }

  function preview() {
    try {
      if (draft) open(readExperiment(draft), active?.savedId);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
    }
  }

  function remove() {
    try {
      const updated = library.filter(entry => entry.id !== active?.savedId);
      localStorage.setItem(EXPERIMENT_STORAGE_KEY, JSON.stringify(updated));
      setLibrary(updated);
      setCurrent(null);
      setConfirmRemoval(false);
      setMessage({ text: "Local Gallery copy removed." });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
    }
  }

  const link = active?.experiment.scene;
  const scene = link && scenes.find(scene => scene.projectId === link.projectId && scene.documentId === link.documentId);
  const savedLink = link ? qualifyExperimentScene(link, scene ?? undefined) : undefined;
  const sceneLink = link && scene && savedLink?.status === "current" && activeSource?.documentId === scene.documentId ?
    qualifyExperimentScene(link, { ...scene, source: activeSource }) : savedLink;
  const matches = (experiment: Experiment) => `${experiment.title} ${experiment.theory}`.toLowerCase().includes(query.trim().toLowerCase());
  return <section className="math-experiments" aria-label="Mathematical experiments" data-testid="math-experiments">
    <header className="math-experiments__heading">
      <h2>{draft ? "Mathematical Experiment Builder" : active?.experiment.title ?? "Mathematical experiments"}</h2>
      <div className="experiment-toolbar">
        {(active || draft) && <button type="button" onClick={() => { setCurrent(null); setDraft(null); setMessage(null); setConfirmRemoval(false); setPublicId(null); }}>Browse experiments</button>}
        {!active && !draft && <>
          <button type="button" className="experiment-primary" onClick={() => { setDraft(newExperiment()); setMessage(null); }}>New experiment</button>
          <label className="experiment-file">Import experiment or run<input type="file" accept=".json,application/json" onChange={async event => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            input.value = "";
            if (!file) return;
            try {
              if (file.size > MAX_EXPERIMENT_FILE_BYTES) throw new RangeError("Choose an experiment file smaller than 512 KB.");
              const { experiment, values } = readExperimentFile(JSON.parse(await file.text()));
              open(experiment, undefined, values);
              setMessage({ text: "Experiment opened." });
            } catch (error) {
              setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
            }
          }} /></label>
        </>}
        {active && !draft && <>
          <button type="button" onClick={() => { setDraft(active.experiment); setMessage(null); setConfirmRemoval(false); }}>
            {active.savedId ? "Edit experiment" : "Customize experiment"}
          </button>
          <button type="button" onClick={() => downloadExperiment(active.experiment)}>Download definition</button>
          {active.savedId && <button type="button" onClick={() => setConfirmRemoval(true)}>Remove local copy</button>}
        </>}
      </div>
    </header>
    {confirmRemoval && <div role="group" aria-label="Remove local experiment" className="experiment-toolbar">
      <span>Remove this experiment from your Gallery?</span>
      <button type="button" onClick={remove}>Remove experiment</button>
      <button type="button" onClick={() => setConfirmRemoval(false)}>Keep experiment</button>
    </div>}
    {message && <p className="experiment-message" role={message.error ? "alert" : "status"}>{message.text}</p>}
    {active && !draft && (active.publication ? <ShareExperiment key={active.publication.id} id={active.publication.id} />
      : <PublishWorksheet key={runnerId} experiment={active.experiment} onPublished={publication => {
        setCurrent({ ...active, publication });
        setMessage({ text: "Worksheet published to the public Gallery." });
      }} />)}
    {draft ? <>
      <ExperimentEditor draft={draft} scenes={scenes} onChange={setDraft} />
      <div className="experiment-toolbar">
        <button type="button" className="experiment-primary" onClick={save}>Save to my Gallery</button>
        <button type="button" onClick={preview}>Run preview</button>
        <button type="button" onClick={() => { setDraft(null); setMessage(null); }}>Cancel editing</button>
      </div>
    </> : active ? <ExperimentRunner key={runnerId} experiment={active.experiment} values={active.values}
      sceneLink={sceneLink} onOpenScene={scene => {
        try { onOpenScene(scene); setMessage(null); }
        catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), error: true }); }
      }}
      onValues={values => setCurrent({ ...active, values })}
      onExportRun={results => download(JSON.stringify({ format: "math3d-experiment-run", version: 1, experiment: active.experiment,
        values: active.values, results }, null, 2), "application/json", `${filename(active.experiment.title)}.math3d-run.json`)}
      onExportTable={(rows, suffix) => download(csv(rows), "text/csv;charset=utf-8", `${filename(active.experiment.title)}-${suffix}.csv`)}
    /> : <>
      <nav className="experiment-toolbar" aria-label="Experiment collections">
        <button type="button" aria-pressed={!publicGallery} onClick={() => { setPublicGallery(false); setPublicId(null); }}>Local and starter worksheets</button>
        <button type="button" aria-pressed={publicGallery} onClick={() => setPublicGallery(true)}>Public Gallery</button>
      </nav>
      {publicGallery ? <PublicExperimentGallery initialId={publicId}
        onRun={({ experiment, ...publication }) => { setPublicId(null); open(experiment, undefined, initialExperimentValues(experiment), publication); }}
        onDownload={downloadExperiment} /> : <>
      <label className="experiment-search">Search experiments<input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)}
        placeholder="Search by topic or title" /></label>
      {library.length > 0 && <section>
        <h3>My experiments</h3>
        <div className="experiment-cards">{library.filter(entry => matches(entry.experiment)).map(({ id, experiment }) =>
          <button type="button" key={id} onClick={() => open(experiment, id)}>{experiment.title}</button>)}</div>
      </section>}
      <section>
        <h3>Starter experiments</h3>
        <div className="experiment-cards">{experimentTemplates.filter(matches).map(experiment =>
          <button type="button" key={experiment.title} onClick={() => open(experiment)}>{experiment.title}</button>)}</div>
      </section>
      {!experimentTemplates.some(matches) && !library.some(entry => matches(entry.experiment)) && <p>No experiments match this search.</p>}
      </>}
    </>}
  </section>;
}
