// Run real UI and physics. The fast-forward hook exists only in this test bundle.
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
mkdirSync('test-results', { recursive: true })
const bundle = await build({
  stdin: {
    loader: 'ts',
    resolveDir: process.cwd(),
    contents:
      readFileSync('main.ts', 'utf8') +
      `
Object.assign(window,{
 fastForward(){
   if(!isSolo(stage))me.controller='ai'
   drive(320)
   return {state,stage,clock,finishTime,record:record?.time,slot:cfg.slot}
 },
 echoReady:()=>echo?.parent===world.scene
})
`,
  },
  write: false,
  bundle: true,
})
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1024, height: 690 },
    hasTouch: true,
  })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(String(e))
  })
  await p.addInitScript(() => {
    delete Navigator.prototype.gpu
  })
  await p.route('https://localhost/**', (route) => {
    const file = new URL(route.request().url()).pathname
    if (file === '/main.ts')
      return route.fulfill({
        body: bundle.outputFiles[0].text,
        contentType: 'text/javascript',
      })
    if (file === '/index.html' || file === '/style.css')
      return route.fulfill({ path: resolve(file.slice(1)) })
    const path = resolve('public', '.' + file)
    return path.startsWith(resolve('public') + sep)
      ? route.fulfill({ path })
      : route.abort()
  })
  await p.goto('https://localhost/index.html')
  const snap = (name) =>
    p.screenshot({ path: 'test-results/event-' + name + '.jpg' })
  await p.waitForSelector('#trial:enabled')
  await p.click('#trial')
  await p.locator('#options select').last().selectOption({ index: 1 })
  await snap('setup')
  await p.click('#accept')
  async function finish(stage) {
    await p.waitForSelector('#hud')
    await p.keyboard.down('ArrowUp')
    const state = await p.evaluate(() => window.fastForward())
    await p.keyboard.up('ArrowUp')
    console.log(
      state.stage,
      state.state,
      state.slot,
      Math.round(state.finishTime),
    )
    assert.equal(state.stage, stage)
    assert.equal(state.state, 'results')
    await snap(stage)
    return state
  }
  await finish('time')
  assert.match(await p.innerText('#results'), /Fantasma guardado/)
  await p.click('#resume')
  assert(await p.evaluate(() => window.echoReady()))
  await p.click('#pause')
  await p.click('#restart')
  await p.waitForSelector('#hud')
  await p.click('#pause')
  await p.click('#exit')
  await p.click('#weekend')
  await p.locator('#options select').first().selectOption({ index: 0 })
  await p.click('#accept')
  await finish('qualifying')
  await p.click('#resume')
  const sprint = await finish('sprint')
  await p.click('#resume')
  const gp = await finish('grandprix')
  assert.equal(sprint.slot, gp.slot)
  assert.match(await p.innerText('#results'), /puntos/)
  assert.equal(errors.length, 0)
  console.log('OK events')
} finally {
  await browser.close()
}
