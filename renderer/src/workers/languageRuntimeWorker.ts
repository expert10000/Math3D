import { createNativeRuntime } from "../../../packages/core/src/languageRuntime";
const runtime = createNativeRuntime();
self.onmessage = ({ data }) => {
  const reply = runtime.execute(data.input);
  self.postMessage({ id: data.id, reply: JSON.stringify(reply) });
};
