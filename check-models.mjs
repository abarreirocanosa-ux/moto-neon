// Validate the real exported GLBs and render representative views in the game studio.
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
mkdirSync('test-results', { recursive: true })
const counts = []
for (let level = 0; level < 3; level++) {
  const bytes = readFileSync('public/models/moto' + level + '.glb')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const data = JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString(),
  )
  const names = data.nodes.map((n) => n.name)
  for (const [part, n] of [
    ['Body', 5],
    ['Helmet', 3],
    ['Rider', 3],
  ]) {
    const unique = new Set()
    for (let i = 0; i < n; i++) {
      const index = names.indexOf(part + i)
      assert(index >= 0)
      unique.add(data.nodes[index].mesh)
    }
    assert.equal(unique.size, n)
  }
  if (level < 2) {
    for (const node of data.nodes.filter((n) => /^Body\d+$/.test(n.name))) {
      const plate = data.meshes[node.mesh].primitives.find(
        (p) => data.materials[p.material].name === 'Plate',
      )
      assert(
        plate && plate.attributes.TEXCOORD_0 !== undefined,
        'Missing front number UV',
      )
    }
  }
  counts.push(
    data.meshes
      .flatMap((m) => m.primitives)
      .reduce((sum, p) => sum + data.accessors[p.indices].count / 3, 0),
  )
}
assert(counts[0] > counts[1] && counts[1] > counts[2])
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import * as T from 'three'
import {display,fetchModel,bike} from './bike.ts'
import {profiles,grid,defaults,makers} from './race.ts'
import {studio} from './environment.ts'
const w=630,h=388
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(w,h)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.04
const scene=studio()
const camera=new T.PerspectiveCamera(26,w/h,.05,30)
window.lineup=async()=>{
 await Promise.all([0,1,2].map(fetchModel))
 const board=document.createElement('canvas')
 board.width=w*3
 board.height=h*5
 const ctx=board.getContext('2d')
 const field=grid(defaults)
 const sizes=[0,0,0]
 for(const r of field){
    const model=bike(r)
    for(const [level,dist] of [0,5,50].entries()){
      r.lean=.91
      r.v=42
      r.load=.23
      model.move(dist,2,false)
      model.group.updateMatrixWorld()
      let tris=0
      model.group.traverseVisible(o=>{
       if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Pose: '+o.name)
       if(o.isMesh)tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3
      })
      sizes[level]=Math.max(tris,sizes[level])
      if(level<2){
       const kit=model.group.getObjectByName('Body')
       if(kit?.userData.pattern!=='Body'+r.p.brand)throw Error('Wrong fairing')
      }
    }
 }
 for(const [b,maker] of makers.entries()){
   const p=profiles.find(p=>p.brand===b)
   const obj=display(p)
   scene.add(obj)
   for(let col=0;col<3;col++){
     if(!col)camera.position.set(-4.18,1.35,-.84)
     else if(col===1)camera.position.set(-1.72,2.38,-4.19)
     else camera.position.set(2.22,1.48,3.99)
     camera.lookAt(0,.77,0)
     renderer.render(scene,camera)
     ctx.drawImage(renderer.domElement,col*w,b*h)
     ctx.font='italic 900 14px Arial'
     ctx.fillStyle='#98fff4'
     if(!col)ctx.fillText(maker.name.toUpperCase()+'   /   '+maker.model.toUpperCase(),20,b*h+28)
   }
   scene.remove(obj)
 }
 return {sizes,picture:board.toDataURL('image/jpeg',.92)}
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
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('https://localhost/**', (route) => {
    const f = new URL(route.request().url()).pathname
    return /^\/models\/moto[012]\.glb$/.test(f)
      ? route.fulfill({ path: resolve('public', '.' + f) })
      : route.fulfill({ contentType: 'text/html', body: '<body></body>' })
  })
  await page.goto('https://localhost/')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const { sizes, picture } = await page.evaluate(() => window.lineup())
  assert(sizes[0] > sizes[1] && sizes[1] > sizes[2] && sizes[2] > 500)
  assert.deepEqual(errors, [])
  console.log('22 riders, maximum visible triangles per LOD', sizes)
  writeFileSync(
    'test-results/paddock.jpg',
    Buffer.from(picture.split(',')[1], 'base64'),
  )
} finally {
  await browser.close()
}
