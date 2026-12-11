import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

test('saved Complex gap comparison locates moving poles without changing the live map', async () => {
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      const state = { requests: 0 };
      Object.assign(window, { complexGapTest: state });
      class TestWorker extends NativeWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (String(url).includes('complexMap')) {
            const post = this.postMessage.bind(this);
            this.postMessage = ((message: unknown) => { state.requests++; post(message); }) as typeof this.postMessage;
          }
        }
      }
      window.Worker = TestWorker;
    });
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', {name:'Complex map', exact:true}).click();
    const panel = page.getByTestId('complex-map-controls'), lab = panel.getByTestId('complex-map-workbench');
    const comparison = lab.getByRole('region', {name:'Saved gap comparison'});
    const family = lab.getByLabel('Parameter family', {exact:true});
    const parameter = lab.getByLabel('Family parameter', {exact:true});
    const save = lab.getByRole('button', {name:'Save comparison snapshot'});
    const locate = (index: number) => lab.getByRole('button', {name:`Locate Snapshot ${index} gap 1 at Im(z) = 0`, exact:true});
    const ready = async () => {
      await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', {timeout:30000});
      for (const id of ['complex-map-analysis-status','complex-map-grid-status','complex-map-tool-status','complex-map-overlay-status','complex-map-color-status']) {
        await expect(panel.getByTestId(id)).toHaveAttribute('data-state','ready',{timeout:30000});
      }
    };
    await lab.getByRole('button', {name:'Families', exact:true}).click();
    await family.selectOption('2');
    await parameter.fill('0.5');
    await ready();
    await save.click();
    await parameter.fill('0.75');
    await ready();
    await save.click();
    await expect(locate(2)).toBeVisible();
    await ready();

    await panel.getByLabel('Probe real coordinate', {exact:true}).fill('0.5');
    await panel.getByLabel('Probe imaginary coordinate', {exact:true}).fill('0.25');
    await panel.getByRole('button', {name:'Inspect coordinates', exact:true}).click();
    const point = panel.getByTestId('complex-map-point-values');
    await expect(point).toHaveAttribute('data-u', '0.5');
    const source = await panel.getByLabel('Complex map function', {exact:true}).inputValue();
    const requests = () => page.evaluate(() => (window as unknown as {complexGapTest:{requests:number}}).complexGapTest.requests);
    const prior = await requests();

    await locate(1).focus();
    await page.keyboard.press('Enter');
    await expect(locate(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(comparison).toContainText('Separate from all reported ranges in Snapshot 2.');
    const band = (index: number) => comparison.getByTestId(`complex-map-gap-snapshot-${index}`).getByTestId('complex-map-gap-band');
    const first = await band(1).evaluate(el => [Number(el.getAttribute('data-from')), Number(el.getAttribute('data-to')), el.getBoundingClientRect().left]);
    const second = await band(2).evaluate(el => [Number(el.getAttribute('data-from')), Number(el.getAttribute('data-to')), el.getBoundingClientRect().right]);
    expect(first[0]).toBeLessThanOrEqual(-.5);
    expect(first[1]).toBeGreaterThanOrEqual(-.5);
    expect(second[0]).toBeLessThanOrEqual(-.75);
    expect(second[1]).toBeGreaterThanOrEqual(-.75);
    expect(second[1]).toBeLessThan(first[0]);
    expect(second[2]).toBeLessThan(first[2]);
    await locate(2).click();
    await expect(comparison).toContainText('Separate from all reported ranges in Snapshot 1.');
    await locate(1).click();
    await expect(point).toHaveAttribute('data-u', '0.5');
    await expect(panel.getByRole('button', {name:'Unpin point'})).toBeEnabled();
    await expect(panel.getByLabel('Complex map function', {exact:true})).toHaveValue(source);
    expect(await requests()).toBe(prior);

    await family.selectOption('0');
    await ready();
    await save.click();
    await expect(locate(1)).toBeVisible();
    await expect(comparison).toHaveCount(0);
    await locate(1).click();
    await expect(comparison.getByTestId('complex-map-gap-snapshot-2')).toContainText('No gap reported on this sampled slice.');
    await lab.getByRole('button', {name:'Clear snapshots'}).click();
    await expect(comparison).toHaveCount(0);

    await panel.getByLabel('Im(z) min', {exact:true}).fill('0.25');
    await ready();
    await save.click();
    await panel.getByLabel('Im(z) min', {exact:true}).fill('-2');
    await family.selectOption('2');
    await ready();
    await save.click();
    await locate(2).click();
    await expect(comparison.getByTestId('complex-map-gap-snapshot-1')).toContainText('This slice is outside the saved domain.');
  } finally { await closeSurfaceApp(ctx); }
});
