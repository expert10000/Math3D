import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

test('Complex source workers cancel, retry and exclude stale candidates while controls remain usable', async () => {
  test.setTimeout(180000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const page = ctx.page;
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      const control = { hold: true, failNext: false, started: 0, terminated: 0,
        held: [] as { source: string | undefined; deliver: () => void }[],
        release() { this.hold = false; this.held.splice(0).forEach(item => item.deliver()); } };
      (window as any).__complexWorkerTest = control;
      function ControlledWorker(url: string | URL, options?: WorkerOptions) {
        const worker = new NativeWorker(url, options);
        if (String(url).includes('complexMapAnalysisWorker')) {
          control.started++;
          worker.addEventListener('message', event => {
            if (control.failNext) {
              control.failNext = false; event.stopImmediatePropagation();
              worker.onmessage?.call(worker, new MessageEvent('message', { data: { ...event.data, type: 'source-error', error: 'Injected computation failure' } }));
            } else if (control.hold) {
              event.stopImmediatePropagation();
              const handler = worker.onmessage;
              // Deliberately retain already-queued callbacks even after terminate to verify the freshness guard.
              control.held.push({ source: event.data.result?.source?.fExpr, deliver: () => handler?.call(worker, event) });
            }
          });
          const terminate = worker.terminate.bind(worker);
          worker.terminate = () => { control.terminated++; terminate(); };
        }
        return worker;
      }
      ControlledWorker.prototype = NativeWorker.prototype;
      Object.setPrototypeOf(ControlledWorker, NativeWorker);
      window.Worker = ControlledWorker as unknown as typeof Worker;
    });
    await resetSurfaceAppState(page); await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls'), lab = panel.getByTestId('complex-map-workbench');
    const status = lab.getByTestId('complex-map-analysis-status');
    const meshReady = () => expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    const ready = () => expect(status).toHaveAttribute('data-state', 'ready', { timeout: 30000 });
    const held = async (source: string) => expect.poll(() => page.evaluate(s => (window as any).__complexWorkerTest.held.some((row: any) => row.source === s), source)).toBe(true);
    await panel.getByRole('button', { name: 'z^2', exact: true }).click(); await meshReady(); await held('z^2');
    await expect(status).toHaveAttribute('data-state', 'running');
    await lab.getByRole('button', { name: 'Cancel source analysis', exact: true }).click();
    await expect(status).toHaveAttribute('data-state', 'cancelled');
    await page.evaluate(() => (window as any).__complexWorkerTest.release());
    await expect(status).toHaveAttribute('data-state', 'cancelled');
    await expect(page.getByTestId('complex-map-global-analysis-state')).toContainText('cancelled');
    await lab.getByRole('button', { name: 'Retry source analysis', exact: true }).click(); await ready();

    await page.evaluate(() => { (window as any).__complexWorkerTest.hold = true; });
    await panel.getByLabel('Complex map function', { exact: true }).fill('(z-1)^2'); await meshReady(); await held('(z-1)^2');
    await expect(status).toHaveAttribute('data-state', 'running');
    const critical = page.getByTestId('complex-math-inspector').getByText(/^Critical z/);
    await expect(critical).toHaveCount(0);
    const started = await page.evaluate(() => (window as any).__complexWorkerTest.started);
    await panel.getByLabel('Value scale', { exact: true }).fill('2'); await meshReady();
    expect(await page.evaluate(() => (window as any).__complexWorkerTest.started)).toBe(started);
    await panel.getByLabel('Complex map function', { exact: true }).fill('z^2-1'); await meshReady(); await held('z^2-1');
    await page.evaluate(() => (window as any).__complexWorkerTest.release()); await ready();
    await expect(critical).toContainText('w ≈ -1');
    await expect(panel.getByTestId('complex-map-z-features').locator('[data-feature-kind="zero"]')).toHaveCount(2);

    await page.evaluate(() => { (window as any).__complexWorkerTest.failNext = true; });
    await panel.getByLabel('Complex map function', { exact: true }).fill('z^3'); await meshReady();
    await expect(status).toHaveAttribute('data-state', 'error');
    await expect(status).toContainText('Injected computation failure');
    await expect(critical).toHaveCount(0);
    await lab.getByRole('button', { name: 'Retry source analysis', exact: true }).click(); await ready();
    await expect(critical).toHaveCount(1);
    expect(await page.evaluate(() => (window as any).__complexWorkerTest.terminated)).toBeGreaterThan(1);
  } finally { await closeSurfaceApp(ctx); }
});
