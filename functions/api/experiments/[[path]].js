import { routeExperiments } from "../../../apps/web/cloudflare/experiment-gallery.mjs";

export function onRequest(context) {
  return routeExperiments(context);
}
