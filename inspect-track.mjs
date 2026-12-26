// Capture independent viewpoints of the generated environment without changing the race camera.
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { resolve } from 'node:path'
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import * as T from "three"
import {circuit} from "./environment.ts"
import {pos,yaw,circuits,active,L,bend} from "./track.ts"
import {bike,fetchModel} from "./bike.ts"
import {grid,defaults} from "./race.ts"
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1080,608)
renderer.toneMapping=T.ACESFilmicToneMapping
document.body.appendChild(renderer.domElement)
let world=circuit()
const pilot=grid(defaults)[11]
pilot.d=469;pilot.v=32;pilot.lean=-.64;pilot.load=.24
window.prepare=async()=>{
 await Promise.all([0,2].map(fetchModel))
 const rider=bike(pilot)
 rider.move(0,2,false)
 rider.group.position.copy(pos(pilot.d,0));rider.group.rotation.y=yaw(pilot.d)
 world.scene.add(rider.group)
}
window.allTracks=()=>{
 const board=document.createElement("canvas")
 board.width=4*320
 board.height=6*198
 const ctx=board.getContext("2d")
 ctx.fillStyle="#101321"
 ctx.fillRect(0,0,board.width,board.height)
 ctx.font="bold 13px Arial"
 renderer.setSize(640,360)
 for(const [venue,c] of circuits.entries()){
   world.dispose()
   grid({...defaults,venue})
   if(active!==c) throw new Error(c.title)
   world=circuit()
   let turn=180
   for(let i=181;i<L;i++) if(Math.abs(bend(i))>0.008){turn=i;break}
   window.draw(turn-47,0,2.1,turn-10,0,1.1,venue%3,2)
   const x=(venue%4)*320,y=Math.floor(venue/4)*198
   ctx.drawImage(renderer.domElement,x,y,320,180)
   ctx.fillStyle="#93fff7"
   ctx.fillText(c.title,x+6,y+194)
 }
 return board.toDataURL("image/jpeg",.91)
}
const camera=new T.PerspectiveCamera(54,1080/608,.05,850)
window.draw=(d,x,y,target,across,height,weather,t)=>{
 world.weather(weather)
 camera.position.copy(pos(d,x,y))
 camera.lookAt(pos(target,across,height))
 world.update(camera.position,t,[])
 renderer.render(world.scene,camera)
}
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
  const page = await browser.newPage({ viewport: { width: 1080, height: 608 } })
  await page.route('https://localhost/**', (route) =>
    route.request().url().endsWith('.png')
      ? route.fulfill({ path: resolve('dist/asphalt.png') })
      : new URL(route.request().url()).pathname.endsWith('.glb')
        ? route.fulfill({
            path: resolve(
              'dist/models',
              new URL(route.request().url()).pathname.split('/').pop(),
            ),
          })
        : route.fulfill({
            contentType: 'text/html',
            body: '<body style="margin:0">',
          }),
  )
  await page.goto('https://localhost/')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(() => window.prepare())
  for (const [title, params] of Object.entries({
    piloto: [467.28, 1.52, 1.27, 469, -0.38, 0.889, 1, 1],
    casco: [470.38, -1.34, 1.46, 469, -0.36, 1.035, 1, 1],
    tribuna: [62, -8, 4, 73, -20, 5, 1, 1],
    boxes: [13, 4, 5, 41, 17, 6, 0, 2],
    curva: [431, 0, 2, 473, 1, 1, 2, 2],
    pista: [2106, 0, 2, 2130, 1, 1.8, 1, 4],
  })) {
    await page.evaluate((a) => window.draw(...a), params)
    await page.screenshot({
      path: 'test-results/' + title + '.jpg',
      quality: 94,
    })
  }
  if (process.argv.includes('--all')) {
    const { writeFileSync } = await import('node:fs')
    const data = await page.evaluate(() => window.allTracks())
    writeFileSync(
      'test-results/circuitos.jpg',
      Buffer.from(data.split(',')[1], 'base64'),
    )
  }
} finally {
  await browser.close()
}
