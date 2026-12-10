import { expect,test } from '@playwright/test';
import { closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

test('Complex hover preserves final positions and pins while reusing plane drawings and color jobs',async()=>{
  test.setTimeout(180000);const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const page=ctx.page;
    await page.addInitScript(()=>{
      const NativeWorker=window.Worker;
      (window as any).__hoverWorkersStarted=0;
      function CountedWorker(url:string|URL,options?:WorkerOptions){if(String(url).includes('complexMap'))(window as any).__hoverWorkersStarted++;return new NativeWorker(url,options);}
      CountedWorker.prototype=NativeWorker.prototype;Object.setPrototypeOf(CountedWorker,NativeWorker);window.Worker=CountedWorker as unknown as typeof Worker;
    });
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),z=panel.getByTestId('complex-map-z-plane'),w=panel.getByTestId('complex-map-w-plane'),point=panel.getByTestId('complex-map-point-values');
    await panel.getByLabel('Map input',{exact:true}).selectOption('fz');
    await panel.getByLabel('Complex map function',{exact:true}).fill('z');
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    for(const id of ['complex-map-grid-status','complex-map-analysis-status','complex-map-color-status'])await expect(panel.getByTestId(id)).toHaveAttribute('data-state','ready',{timeout:30000});
    await z.scrollIntoViewIfNeeded();
    const zGeneration=await z.getAttribute('data-static-generation'),wGeneration=await w.getAttribute('data-static-generation');
    const workers=await page.evaluate(()=>(window as any).__hoverWorkersStarted);
    const burst=async(testId:string,positions:[number,number][],pin?:[number,number])=>page.getByTestId(testId).evaluate((element,args)=>{
      const box=element.getBoundingClientRect();
      const fire=(type:string,p:[number,number])=>element.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:box.left+p[0]/240*box.width,clientY:box.top+p[1]/240*box.height,button:0}));
      args.positions.forEach(p=>fire('pointermove',p));if(args.pin)fire('pointerdown',args.pin);
    },{positions,pin});
    // Both events occur in one task: the old throttle dropped the second (final) position.
    await burst('complex-map-z-plane',[[80,80],[168,72]]);
    await expect.poll(async()=>Number(await point.getAttribute('data-u'))).toBeCloseTo(1.08,8);
    await expect.poll(async()=>Number(await point.getAttribute('data-v'))).toBeCloseTo(1.08,8);
    await expect(z).toHaveAttribute('data-static-generation',zGeneration!);await expect(w).toHaveAttribute('data-static-generation',wGeneration!);
    await burst('complex-map-w-plane',[[80,80],[150,100]]);
    await expect(point).toHaveAttribute('data-source','w');await expect(panel.getByTestId('complex-map-inverse-residual')).toContainText('approximate');
    await expect(z).toHaveAttribute('data-static-generation',zGeneration!);await expect(w).toHaveAttribute('data-static-generation',wGeneration!);
    expect(await page.evaluate(()=>(window as any).__hoverWorkersStarted)).toBe(workers);
    await burst('complex-map-z-plane',[[90,90],[180,80]],[120,120]);
    // Allow the coalescing deadline to pass; a queued preview must not overwrite the pin.
    await page.waitForTimeout(100);
    await expect.poll(async()=>Number(await point.getAttribute('data-u'))).toBeCloseTo(0,8);
    await expect.poll(async()=>Number(await point.getAttribute('data-v'))).toBeCloseTo(0,8);
    await expect(panel.getByRole('button',{name:'Unpin point',exact:true})).toBeEnabled();
    await panel.getByRole('button',{name:'Unpin point',exact:true}).click();
    await burst('complex-map-z-plane',[[90,90],[180,80]]);
    await z.dispatchEvent('pointerout',{relatedTarget:null});await page.waitForTimeout(100);
    await expect.poll(async()=>Number(await point.getAttribute('data-u'))).toBeCloseTo(-.675,8);
    // A rebuild invalidates the drawing and index; hover must use the new source.
    await panel.getByLabel('Complex map function',{exact:true}).fill('z+1');
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await burst('complex-map-z-plane',[[120,120]]);await expect(point).toContainText('1 + 0i');
    expect(await z.getAttribute('data-static-generation')).not.toBe(zGeneration);
  }finally{await closeSurfaceApp(ctx);}
});
