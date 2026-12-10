import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

test('Complex map reuses mathematical diagnostics while rebuilding display geometry', async () => {
  test.setTimeout(180000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls'), lab = panel.getByTestId('complex-map-workbench');
    const ready = async () => { await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 }); await expect(panel.getByTestId('complex-map-analysis-status')).toHaveAttribute('data-state', 'ready', { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state', 'ready', { timeout: 30000 }); };
    await panel.getByRole('button', { name: 'z^2', exact: true }).click();
    await ready();
    const first = await lab.getAttribute('data-analysis-generation');
    expect(Number(first)).toBeGreaterThan(0);
    await panel.getByLabel('Probe real coordinate', { exact: true }).fill('0.5');
    await panel.getByLabel('Probe imaginary coordinate', { exact: true }).fill('0.25');
    await panel.getByRole('button', { name: 'Inspect coordinates', exact: true }).click();
    const point = panel.getByTestId('complex-map-point-values');
    await expect(point).toContainText('0.1875 + 0.25i');
    await panel.getByLabel('Value scale', { exact: true }).fill('3'); await ready();
    await expect(lab).toHaveAttribute('data-analysis-generation', first!);
    await panel.getByLabel('Complex map representation', { exact: true }).selectOption('both'); await ready();
    await expect(lab).toHaveAttribute('data-analysis-generation', first!);
    await expect(page.getByTestId('surface-primary-viewer')).toHaveAttribute('data-complex-map-highlight-count', '2');
    await expect(point).toContainText('0.1875 + 0.25i');

    await lab.getByRole('button', { name: 'Algebraic', exact: true }).click();
    await lab.getByLabel('Algebraic equation', { exact: true }).fill('w^3-w-z=0');
    await lab.getByRole('button', { name: 'Apply equation', exact: true }).click(); await ready();
    const algebraic = await lab.getAttribute('data-analysis-generation');
    expect(Number(algebraic)).toBeGreaterThan(Number(first));
    const collisions = page.getByTestId('complex-math-inspector').getByText(/^Branch collision z/);
    await expect(collisions).toHaveCount(2);
    await panel.getByLabel('Value scale', { exact: true }).fill('2'); await ready();
    await expect(lab).toHaveAttribute('data-analysis-generation', algebraic!);
    await expect(collisions).toHaveCount(2);
    await lab.getByLabel('Algebraic equation', { exact: true }).fill('w^2-z=0');
    await lab.getByRole('button', { name: 'Apply equation', exact: true }).click(); await ready();
    await expect.poll(async () => Number(await lab.getAttribute('data-analysis-generation'))).toBeGreaterThan(Number(algebraic));
    await expect(collisions).toHaveCount(1);
  } finally { await closeSurfaceApp(ctx); }
});
