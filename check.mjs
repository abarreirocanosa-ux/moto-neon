import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
const { mkdirSync } = await import('node:fs')
mkdirSync('test-results', { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const fallback of [true, false]) {
    const p = await browser.newPage({
      viewport: fallback
        ? { width: 1024, height: 666 }
        : { width: 1000, height: 600 },
      hasTouch: fallback,
    })
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 200))
    })
    if (fallback)
      await p.addInitScript(() => {
        delete Navigator.prototype.gpu
      })
    else
      await p.addInitScript(() => {
        window.pad = {
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 16 }, () => ({
            pressed: false,
            value: 0,
          })),
        }
        navigator.getGamepads = () => [window.pad]
      })
    await p.route('https://localhost/**', (route) => {
      const file = resolve(
        'dist',
        '.' + new URL(route.request().url()).pathname,
      )
      if (!file.startsWith(resolve('dist') + sep)) return route.abort()
      return route.fulfill({ path: file })
    })
    const slowGrid = !fallback && process.argv.includes('--slow-grid')
    if (slowGrid)
      await p.addInitScript(() => {
        const next = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = (fn) =>
          next((t) => {
            if (
              document.body?.dataset.renderer === 'WebGPU' &&
              document.getElementById('hud')?.hidden === false
            ) {
              setTimeout(() => fn(performance.now()), 72)
            } else fn(t)
          })
      })
    const live = process.argv.includes('--production')
    const response = await p.goto(
      live
        ? 'https://moto-neon-sepia.vercel.app/'
        : 'https://localhost/index.html',
    )
    assert.equal(response.status(), 200)
    if (live)
      assert.equal(new URL(p.url()).hostname, 'moto-neon-sepia.vercel.app')
    await p.waitForSelector('#start:enabled', { timeout: 30000 })
    const backend = await p.getAttribute('body', 'data-renderer')
    console.log(backend)
    if (fallback) assert.equal(backend, 'WebGL')
    const snap = (name) =>
      p.screenshot({ path: 'test-results/' + backend + name + '.jpg' })
    assert.equal(await p.locator('#name option').count(), 22)
    await snap('menu')
    await p.click('#toggleRider')
    await snap('bike')
    await p.click('#toggleRider')
    assert.equal(await p.textContent('#toggleRider'), 'Ver solo moto')
    if (fallback) {
      for (const i of [2, 4, 6, 8, 10, 12, 14, 16, 18, 19, 20]) {
        await p.selectOption('#name', String(i))
        await p.waitForTimeout(100)
        await snap('team' + i)
      }
      await p.selectOption('#name', '0')
    }
    if (fallback) {
      await p.setViewportSize({ width: 768, height: 1024 })
      await snap('portrait')
      await p.setViewportSize({ width: 1024, height: 666 })
    }
    await p.click('#sound')
    await p.click('#next')
    await p.click('#start')
    const levels = p.locator('#options select').nth(2)
    assert.equal(await levels.locator('option').count(), 6)
    await levels.selectOption({ index: fallback ? 2 : 4 })
    assert.match(
      await p.innerText('#difficultyNote'),
      fallback ? /duelos/ : /aceleración/,
    )
    if (fallback)
      await p.locator('#options select').nth(3).selectOption({ index: 3 })
    assert.equal(await p.locator('#venue option').count(), 22)
    const venue = fallback ? '19' : '11'
    await p.selectOption('#venue', venue)
    assert.match(await p.innerText('#trackInfo'), fallback ? /5,380/ : /5,900/)
    await snap('config')
    await p.click('#accept')
    await p.waitForSelector('#hud')
    await snap('grid')
    const cdp = await p.context().newCDPSession(p)
    if (fallback) {
      const gas = await p.locator('#gas').boundingBox(),
        stick = await p.locator('#stick').boundingBox()
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: gas.x + 15, y: gas.y + 20, id: 1 },
          { x: stick.x + stick.width * 0.72, y: stick.y + 40, id: 2 },
        ],
      })
      const stickStyle = () =>
        p.locator('#stick div').evaluate((el) => el.style.transform)
      assert.match(await stickStyle(), /^translateX\([1-9]/)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: gas.x + 15, y: gas.y + 20, id: 1 },
          { x: stick.x + stick.width * 0.21, y: stick.y + 40, id: 2 },
        ],
      })
      await p.waitForFunction(() =>
        document
          .querySelector('#stick div')
          .style.transform.startsWith('translateX(-'),
      )
      assert.equal(await p.locator('#gas.held').count(), 1)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: gas.x + 15, y: gas.y + 20, id: 1 },
          { x: stick.x + stick.width * 0.5, y: stick.y + 40, id: 2 },
        ],
      })
    } else
      await p.evaluate(() => {
        window.pad.buttons[7] = { value: 0.8, pressed: true }
      })
    await p.waitForFunction(
      () => Number(document.querySelector('#speed').textContent) > 5,
      null,
      { timeout: 85000 },
    )
    if (slowGrid && backend === 'WebGPU') {
      assert.equal(await p.getAttribute('body', 'data-renderer'), 'WebGL')
      assert.equal(await p.locator('body > canvas').count(), 1)
    }
    await snap('race')
    if (fallback)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
    else
      await p.evaluate(() => {
        window.pad.buttons[7] = { value: 0, pressed: false }
      })
    if (fallback) {
      assert.equal(await p.locator('#pad .held').count(), 0)
      assert.equal(
        await p.locator('#stick div').evaluate((el) => el.style.transform),
        '',
      )
      const brake = await p.locator('#brake').boundingBox()
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: brake.x + 20, y: brake.y + 20, id: 3 }],
      })
      assert.equal(await p.locator('#brake.held').count(), 1)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchCancel',
        touchPoints: [],
      })
      assert.equal(await p.locator('#pad .held').count(), 0)
    }
    await p.keyboard.down('ArrowUp')
    const rate = await p.evaluate(async () => {
      const start = performance.now()
      for (let n = 0; n < 120; n++) await new Promise(requestAnimationFrame)
      return Math.round(120000 / (performance.now() - start))
    })
    console.log(
      '120 frames, headless FPS',
      rate,
      'active renderer',
      await p.getAttribute('body', 'data-renderer'),
    )
    await p.waitForFunction(
      () => Number(document.querySelector('#speed').textContent) > 5,
      null,
      { timeout: 85000 },
    )
    await p.keyboard.up('ArrowUp')
    // A working HUD can mask a stalled GPU canvas. On these two daytime
    // tracks the road and sky fill most of the view, unlike the dark studio.
    const picture = await snap('straight')
    const visible = await p.evaluate(async (data) => {
      const img = new Image()
      img.src = 'data:image/jpeg;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 40
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, 64, 40)
      const pixels = ctx.getImageData(0, 0, 64, 40).data
      let bright = 0
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 210) bright++
      return bright / (64 * 40)
    }, picture.toString('base64'))
    assert(
      visible > 0.34,
      'Race canvas not visible on ' + backend + ' (' + visible + ')',
    )
    await p.keyboard.press('p')
    await p.waitForSelector('#resume')
    await p.click('#exit')
    await p.waitForSelector('#start')
    await p.click('#start')
    assert.equal(await p.inputValue('#venue'), venue)
    await p.selectOption('#venue', '21')
    await p.click('#accept')
    await p.waitForSelector('#hud')
    await snap('valencia')
    await p.click('#pause')
    await p.waitForSelector('#resume')
    assert.equal(await p.innerText('#status'), 'VALENCIA')
    assert.equal(errors.length, 0)
    console.log('OK', backend)
    await p.close()
  }
} finally {
  await browser.close()
}
