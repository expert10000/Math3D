/** Require the real mounted renderer to process two consecutive animation frames
 * before the startup smoke asks Electron to perform its normal graceful quit.
 * A loaded HTML document alone is not evidence that the renderer is responsive.
 * The outer process deadline and exit-marker assertions remain authoritative. */
export const STARTUP_RENDERER_READY_PROBE = `new Promise(resolve => {
  let frames = 0;
  let settled = false;
  const finish = value => {
    if (settled) return;
    settled = true;
    clearTimeout(deadline);
    resolve(value);
  };
  const deadline = setTimeout(() => finish(false), 25000);
  const frame = () => {
    if (settled) return;
    frames = document.querySelector('[data-testid="app-shell"]') ? frames + 1 : 0;
    if (frames >= 2) finish(true);
    else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})`;

export async function waitForStartupRendererResponsive(
  probe: () => Promise<unknown>, timeoutMs = 30000
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Startup renderer did not respond within ${timeoutMs}ms.`)), timeoutMs);
    });
    const responsive = await Promise.race([Promise.resolve().then(probe), timeout]);
    if (responsive !== true) throw new Error("Startup renderer did not mount and paint the application shell.");
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
