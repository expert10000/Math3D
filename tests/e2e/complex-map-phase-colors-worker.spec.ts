import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

test('Complex phase colors cancel, retry and reject obsolete buffers while controls stay usable',async()=>{
  test.setTimeout(180000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const page=ctx.page;
    await page.addInitScript(()=>{
      const NativeWorker=window.Worker;
      const control={hold:true,failNext:false,started:0,held:[] as (()=>void)[],release(){this.hold=false;this.held.splice(0).forEach(f=>f());}};
      (window as any).__phaseWorkerTest=control;
      function ControlledWorker(url:string|URL,options?:WorkerOptions){
        const worker=new NativeWorker(url,options);
        if(String(url).includes('complexMapTaskWorker')){
          const post=worker.postMessage.bind(worker);
          worker.postMessage=((message:any)=>{if(message.task.kind==='colors')control.started++;post(message);}) as typeof worker.postMessage;
          worker.addEventListener('message',event=>{
            if(event.data.kind!=='colors')return;
            const handler=worker.onmessage;
            if(control.failNext){control.failNext=false;event.stopImmediatePropagation();handler?.call(worker,new MessageEvent('message',{data:{...event.data,type:'error',error:'Injected phase color failure'}}));}
            else if(control.hold){event.stopImmediatePropagation();control.held.push(()=>handler?.call(worker,event));}
          });
        }
        return worker;
      }
      ControlledWorker.prototype=NativeWorker.prototype;Object.setPrototypeOf(ControlledWorker,NativeWorker);window.Worker=ControlledWorker as unknown as typeof Worker;
    });
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),status=panel.getByTestId('complex-map-color-status');
    const colors=page.getByTestId('surface-primary-viewer').locator('[data-surface-mesh-color-count]');
    const colorCount=()=>page.getByTestId('surface-primary-viewer').evaluate(element=>Number(element.querySelector<HTMLElement>('[data-surface-mesh-color-count]')?.dataset.surfaceMeshColorCount??0));
    const meshReady=()=>expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    const ready=()=>expect(status).toHaveAttribute('data-state','ready',{timeout:30000});
    const held=()=>expect.poll(()=>page.evaluate(()=>(window as any).__phaseWorkerTest.held.length)).toBeGreaterThan(0);
    const release=()=>page.evaluate(()=>(window as any).__phaseWorkerTest.release());
    await panel.getByRole('button',{name:'z^2',exact:true}).click();await meshReady();await held();
    await panel.getByRole('button',{name:'Cancel phase colors',exact:true}).click();await release();
    await expect(status).toHaveAttribute('data-state','cancelled');await expect.poll(colorCount).toBe(0);
    await panel.getByRole('button',{name:'Retry phase colors',exact:true}).click();await ready();
    await expect.poll(async()=>Number(await colors.getAttribute('data-surface-mesh-color-count'))).toBeGreaterThan(0);
    const first=await page.evaluate(()=>(window as any).__phaseWorkerTest.started);
    await panel.getByLabel('Probe real coordinate',{exact:true}).fill('0.5');await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();
    expect(await page.evaluate(()=>(window as any).__phaseWorkerTest.started)).toBe(first);
    await page.evaluate(()=>{(window as any).__phaseWorkerTest.hold=true;});
    await panel.getByLabel('Magnitude bands',{exact:true}).check();await held();
    await panel.getByLabel('Complex map function',{exact:true}).fill('z^3');await meshReady();
    await release();await ready();
    await page.evaluate(()=>{(window as any).__phaseWorkerTest.failNext=true;});
    await panel.getByLabel('Magnitude bands',{exact:true}).uncheck();
    await expect(status).toHaveAttribute('data-state','error',{timeout:30000});await expect(status).toContainText('Injected phase color failure');
    await expect.poll(colorCount).toBe(0);
    await panel.getByRole('button',{name:'Retry phase colors',exact:true}).click();await ready();
    await panel.getByLabel('Complex map coloring',{exact:true}).selectOption('solid');await expect.poll(colorCount).toBe(0);
  }finally{await closeSurfaceApp(ctx);}
});
