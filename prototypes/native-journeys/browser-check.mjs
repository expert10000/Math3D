// Optional test. Pass a temporary directory containing playwright-core and @sparticuz/chromium.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const require = createRequire(resolve(process.argv[2],'runner.cjs'))
const binary = require('@sparticuz/chromium')
const browser = await require('playwright-core').chromium.launch({
  executablePath:await binary.executablePath(),args:binary.args,headless:true
})
try {
  console.log('Chromium',browser.version(),'isolated schematic only')
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror',e => errors.push(e.message))
  page.setDefaultTimeout(3500)
  await page.goto(pathToFileURL(resolve(process.argv[3])).href)
  const button = name => page.getByRole('button',{name,exact:true})
  const click = name => button(name).click()
  const mode = async name => assert.equal(await page.locator('#stage').getAttribute('data-mode'),name)
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  for (const [width,height] of [[1440,900],[360,640]]) {
    await page.setViewportSize({width,height})
    await mode('split')
    await fits()
    await click('Guided')
    await fits()
    await click('Open in workspace')
    await mode('native')
    await fits()
    await click('Inspect in Mesh')
    await click('Face 23')
    await click('Return to Plot')
    assert.equal(await button('Row 2').getAttribute('aria-pressed'),'true')
    await click('Next · Axis →')
    assert.equal(await button('t 1.5').getAttribute('aria-pressed'),'true')
    await click('Split')
    await mode('split')
    await button('t 4.5').focus()
    await page.keyboard.press('Enter')
    assert.match(await page.locator('#status').textContent(),/face 35/)
    await click('Simulate source edit')
    assert.ok(await button('Start over').isDisabled())
    assert.match(await page.locator('#status').textContent(),/Historical/)
    await fits()
    await click('Reset')
    assert.equal(await button('Row 3').getAttribute('aria-pressed'),'true')
    console.log('PASS',width,height,'layout, modes, detour, linked selection, keyboard, stale guard, reset')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
