import { readExperiment, type Experiment } from "@math3d/core";

const HOSTED_APP = "https://app.math3dlab.com";
const route = "/api/experiments";
const allowedId = /^[a-f0-9]{32}$/;

const hosted = (() => {
  const configured = import.meta.env.VITE_MATH3D_EXPERIMENT_GALLERY_ORIGIN;
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
        return url.origin;
    } catch { /* use the hosted app */ }
  }
  if (typeof window === "undefined") return HOSTED_APP;
  const { hostname, protocol, origin } = window.location;
  return protocol === "https:" && (hostname === "app.math3dlab.com" || hostname.endsWith(".math3d-app.pages.dev") || hostname === "math3d-app.pages.dev")
    ? origin : HOSTED_APP;
})();

export const canPublishHere = typeof window !== "undefined" && window.location.origin === hosted;
export const experimentSignInUrl = `${hosted}${route}/publish?signin=1`;
export const hostedExperimentsUrl = `${hosted}/?experiments=public`;
export const publicationUrl = (id: string) => `${hosted}/?experiment=${encodeURIComponent(id)}`;

export function requestedExperiment() {
  if (typeof window === "undefined") return null;
  const id = new URL(window.location.href).searchParams.get("experiment");
  return id && allowedId.test(id) ? id : null;
}

export function requestedPublicGallery() {
  if (typeof window === "undefined") return false;
  return Boolean(requestedExperiment() || new URL(window.location.href).searchParams.get("experiments") === "public");
}

export class ExperimentPublisherSignIn extends Error {}

export type PublicExperimentSummary = { id: string; title: string; description: string; publishedAt: number };
function readSummary(value: unknown): PublicExperimentSummary {
  const item = value as PublicExperimentSummary | null;
  if (!item || typeof item.id !== "string" || !allowedId.test(item.id) || typeof item.title !== "string" ||
      typeof item.description !== "string" || !Number.isSafeInteger(item.publishedAt)) throw new TypeError("Invalid Gallery response.");
  return { id: item.id, title: item.title, description: item.description, publishedAt: item.publishedAt };
}

async function request(path: string, init?: RequestInit, publishing = false) {
  const response = await fetch(`${hosted}${route}${path}`, { ...init, redirect: "manual", credentials: publishing ? "same-origin" : "omit" });
  if (publishing && (response.status === 401 || response.type === "opaqueredirect" || response.status >= 300 && response.status < 400))
    throw new ExperimentPublisherSignIn("Sign in to manage public worksheets.");
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("The public experiment Gallery is unavailable on this host.");
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "The Gallery request failed.");
  return data;
}

export async function listPublicExperiments({ query, cursor, mine, signal }: { query: string; cursor?: string; mine: boolean; signal: AbortSignal }) {
  const search = new URLSearchParams({ q: query });
  if (cursor) search.set("cursor", cursor);
  const data = await request(`${mine ? "/publish" : ""}?${search}`, { signal }, mine);
  if (!Array.isArray(data?.entries) || data.entries.length > 24 || !(data.cursor === null || typeof data.cursor === "string"))
    throw new TypeError("Invalid Gallery page.");
  return { entries: data.entries.map(readSummary) as PublicExperimentSummary[], cursor: data.cursor as string | null };
}

export async function readPublicExperiment(id: string, signal?: AbortSignal) {
  if (!allowedId.test(id)) throw new TypeError("Invalid worksheet identifier.");
  const data = await request(`/${id}`, { signal });
  return { ...readSummary(data), experiment: { ...readExperiment(data.experiment), scene: null } };
}

export async function publishExperiment(experiment: Experiment) {
  const data = await request("/publish", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...experiment, scene: null }),
  }, true);
  return readSummary(data);
}

export async function unpublishExperiment(id: string) {
  if (!allowedId.test(id)) throw new TypeError("Invalid worksheet identifier.");
  await request(`/publish?id=${id}`, { method: "DELETE" }, true);
}
