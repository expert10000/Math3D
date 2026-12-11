import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

type SliceTestControl = { requests: string[]; hold: boolean; held: (() => void)[] };

test('compares a custom horizontal slice and suppresses superseded evidence', async () => {
  test.setTimeout(240_000);
  const ctx = await launchSurfaceApp({MATH3D_E2E:'1'});
  try {
    const {page} = ctx;
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      const control: SliceTestControl = {requests:[],hold:true,held:[]};
      Object.assign(window,{sliceTestControl:control});
      class TestWorker extends NativeWorker {
        constructor(url:string|URL, options?:WorkerOptions) {
          super(url,options);
          if (!String(url).includes('complexMap')) return;
          const post = this.postMessage.bind(this);
          this.postMessage = ((message:{task?:{kind:string}}) => {
            control.requests.push(message.task?.kind ?? 'source');
            post(message);
          }) as typeof this.postMessage;
          this.addEventListener('message', event => {
            if (event.data.kind !== 'snapshot-slice' || !control.hold) return;
            control.hold = false;
            const handler = this.onmessage;
            event.stopImmediatePropagation();
            control.held.push(() => handler?.call(this,event));
          });
        }
      }
      window.Worker = TestWorker;
    });
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx,1600,1000);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel = page.getByTestId('complex-map-controls'), lab = panel.getByTestId('complex-map-workbench');
    const comparison = lab.getByRole('region',{name:'Saved gap comparison'});
    const analyze = lab.getByRole('button',{name:'Analyze slice',exact:true});
    const slice = lab.getByLabel('Comparison slice Im(z)',{exact:true});
    const save = lab.getByRole('button',{name:'Save comparison snapshot',exact:true});
    const ready = async () => {
      await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
      for (const id of ['complex-map-analysis-status','complex-map-grid-status','complex-map-tool-status','complex-map-overlay-status','complex-map-color-status']) {
        await expect(panel.getByTestId(id)).toHaveAttribute('data-state','ready',{timeout:30000});
      }
    };
    await lab.getByRole('button',{name:'Families',exact:true}).click();
    await lab.getByLabel('Parameter family',{exact:true}).selectOption('3');
    await lab.getByLabel('Family parameter',{exact:true}).fill('-1');
    await ready();
    await save.click();
    await lab.getByLabel('Family parameter',{exact:true}).fill('-0.8');
    await panel.getByLabel('Im(z) max',{exact:true}).fill('1.2');
    await ready();
    await save.click();
    await ready();
    await expect(analyze).toBeEnabled();
    await panel.getByLabel('Probe real coordinate',{exact:true}).fill('0.5');
    await panel.getByLabel('Probe imaginary coordinate',{exact:true}).fill('0.25');
    await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();
    const point = panel.getByTestId('complex-map-point-values');
    await expect(point).toHaveAttribute('data-u','0.5');
    const equation = await panel.getByText('Active equation:',{exact:false}).textContent();
    const requests = () => page.evaluate(() => (window as unknown as {sliceTestControl:SliceTestControl}).sliceTestControl.requests);
    const before = (await requests()).length;

    await slice.fill('1');
    await slice.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as unknown as {sliceTestControl:SliceTestControl}).sliceTestControl.held.length)).toBe(1);
    await expect(lab.getByTestId('complex-map-custom-slice-status')).toContainText('Analyzing Im(z) = 1');
    await slice.fill('1.5');
    await analyze.click();
    await expect(comparison).toContainText('Im(z) = 1.5');
    await expect(comparison.getByTestId('complex-map-gap-snapshot-2')).toContainText('This slice is outside the saved domain.');
    await page.evaluate(() => (window as unknown as {sliceTestControl:SliceTestControl}).sliceTestControl.held.splice(0).forEach(deliver => deliver()));
    await expect(comparison).toContainText('Im(z) = 1.5');

    await slice.fill('1');
    await analyze.click();
    const first = comparison.getByTestId('complex-map-gap-snapshot-1');
    const second = comparison.getByTestId('complex-map-gap-snapshot-2');
    await expect(first).toContainText('An estimated algebraic branch collision');
    await expect(second).not.toContainText('An estimated algebraic branch collision');
    const ranges = await first.getByTestId('complex-map-gap-band').evaluateAll(elements => elements.map(el => [Number(el.getAttribute('data-from')),Number(el.getAttribute('data-to'))]));
    expect(ranges.some(([lower,upper]) => lower <= 0 && upper >= 0)).toBe(true);
    expect((await requests()).slice(before)).toEqual(['snapshot-slice','snapshot-slice','snapshot-slice']);
    await expect(panel.getByText('Active equation:',{exact:false})).toHaveText(equation!);
    await expect(point).toHaveAttribute('data-u','0.5');
    await expect(point).toHaveAttribute('data-v','0.25');
    await expect(panel.getByRole('button',{name:'Unpin point',exact:true})).toBeEnabled();
    await lab.getByRole('button',{name:'Clear snapshots',exact:true}).click();
    await expect(comparison).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
