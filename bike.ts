import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { equipment, rig } from './equipment'
import { finishPaint } from './livery'
import { type Racer, type RiderProfile } from './race'
const sources: T.Group[] = []
const loader = new GLTFLoader()
export async function fetchModel(i: number) {
  sources[i] = (
    await loader.loadAsync('./models/moto' + i + '.glb?v=grid2')
  ).scene
}
const cache = new Map<string, T.Group>()
const palettes: Record<string, [number, number, number]> = {
  Titanium: [0xabaeb5, 0.84, 0.27],
  Carbon: [0x292a30, 0.42, 0.31],
  Ohlins: [0xe8a02c, 0.69, 0.27],
  Visor: [0x15344a, 0.77, 0.13],
  Leather: [0x212126, 0.04, 0.62],
  Rubber: [0x171719, 0, 0.8],
  Lamp: [0xfa1030, 0.2, 0.29],
  Screen: [0x344c65, 0.42, 0.1],
  Heat: [0x9b8064, 0.72, 0.26],
  Slick: [0x28272c, 0.02, 0.65],
}
// The Blender file supplies chassis, suspension, all five body kits and
// three suit and helmet shapes. Only clone the parts used by this entry.
function assemble(source: T.Group, p: RiderProfile) {
  const scene = new T.Group()
  const pick: Record<string, number> = {
    Body: p.brand,
    Rider: (p.id + p.brand) % 3,
    Helmet: Number(p.number) % 3,
  }
  for (const node of source.children) {
    const variant = /^(Body|Rider|Helmet)(\d+)$/.exec(node.name)
    if (variant && pick[variant[1]] !== Number(variant[2])) continue
    const part = node.clone()
    if (variant) {
      part.userData.pattern = node.name
      part.name = variant[1]
    }
    scene.add(part)
  }
  for (const name of [
    'Body',
    'Rider',
    'Helmet',
    'Front',
    'Rear',
    'Frame',
    'Fork',
  ]) {
    if (!scene.getObjectByName(name))
      throw new Error('Missing Blender part: ' + name)
  }
  return scene
}

const numbers = new Map<number, T.MeshStandardMaterial>()
function plate(o: T.Mesh, p: RiderProfile) {
  if (!numbers.has(p.id)) {
    const c = document.createElement('canvas')
    c.width = 384
    c.height = 512
    const g = c.getContext('2d')!
    g.fillStyle = '#' + p.paint.toString(16).padStart(6, '0')
    g.fillRect(0, 0, 384, 512)
    g.lineJoin = 'round'
    g.fillStyle = '#111523'
    g.fillRect(0, 141, 384, 79)
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = '900 italic 53px Arial'
    g.fillText(p.sponsor, 192, 198, 315)
    g.scale(1, 1.5)
    g.font = 'italic 1000 185px Arial'
    g.strokeStyle = '#120f1c'
    g.lineWidth = 22
    g.strokeText(p.number, 192, 298, 303)
    g.fillText(p.number, 192, 298, 303)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    numbers.set(
      p.id,
      new T.MeshStandardMaterial({ map, metalness: 0.06, roughness: 0.45 }),
    )
  }
  o.material = numbers.get(p.id)!
}
const tread = document.createElement('canvas')
tread.width = 256
tread.height = 512
const tc = tread.getContext('2d')!
let seed = 71
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const wear = tc.createImageData(256, 512)
for (let x = 0; x < 256; x++) {
  const track = 3 * random() + 6 * Math.cos(x * 0.26)
  for (let y = 0; y < 512; y++) {
    const k = (y * 256 + x) * 4
    const c =
      39 + track + random() * 11 - 14 * Math.pow(Math.abs(x - 128) / 128, 1.3)
    wear.data.set([c, c, c + 2, 255], k)
  }
}
tc.putImageData(wear, 0, 0)
const tireMap = new T.CanvasTexture(tread)
tireMap.colorSpace = T.SRGBColorSpace
tireMap.wrapT = T.RepeatWrapping
tireMap.anisotropy = 4
const slick = new T.MeshStandardMaterial({
  roughness: 0.68,
  map: tireMap,
  bumpMap: tireMap,
  bumpScale: 0.0018,
})
function rubber(o: T.Mesh) {
  if (!o.geometry.attributes.uv) {
    const a = o.geometry.attributes.position
    const coords = []
    const w = o.parent?.name === 'Front' ? 0.064 : 0.104
    for (let j = 0; j < a.count; j++) {
      coords.push(
        0.5 + (0.5 * a.getX(j)) / w,
        2.4 * a.getY(j) + 2.4 * a.getZ(j),
      )
    }
    o.geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  }
  o.material = slick
}

function model(p: RiderProfile, i: number) {
  const key = p.id + '/' + i
  if (cache.has(key)) return cache.get(key)!.clone()
  const m = assemble(sources[i], p),
    paint = p.paint
  const colors: typeof palettes = {
    ...palettes,
    Plate: [p.paint, 0.22, 0.29],
    Trim: [p.trim, 0.24, 0.31],
    Paint: [paint, 0.29, 0.2],
    Flash: [p.flash, 0.22, 0.24],
  }
  const mats: Record<string, T.MeshStandardMaterial> = {}
  const merged: T.BufferGeometry[] = []
  m.updateMatrixWorld(true)
  m.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const name = o.material.name,
      [color, metalness, roughness] = colors[name]
    o.castShadow = i === 0
    o.material = mats[name] ??= new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      name,
      emissive: name === 'Lamp' ? 0xe01109 : 0,
      emissiveIntensity: name === 'Lamp' ? 1.85 : 0,
      transparent: name === 'Screen',
      opacity: name === 'Screen' ? 0.64 : 1,
      depthWrite: name !== 'Screen',
      side: name === 'Screen' ? T.DoubleSide : T.FrontSide,
    })
    if (i !== 2 && name === 'Slick') rubber(o)
    if (i !== 2 && name === 'Plate') plate(o, p)
    if (i === 2) {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld)
      const c = new T.Color(color),
        // WebGPU reads normalized bytes in groups of four per vertex.
        rgba = new Uint8Array(g.attributes.position.count * 4)
      for (let j = 0; j < g.attributes.position.count; j++) {
        rgba[j * 4] = Math.round(c.r * 255)
        rgba[j * 4 + 1] = Math.round(c.g * 255)
        rgba[j * 4 + 2] = Math.round(c.b * 255)
        rgba[j * 4 + 3] = 255
      }
      g.setAttribute('color', new T.BufferAttribute(rgba, 4, true))
      merged.push(g)
    }
  })
  if (i === 2) {
    m.clear()
    m.add(
      new T.Mesh(
        mergeGeometries(merged),
        new T.MeshStandardMaterial({ vertexColors: true }),
      ),
    )
  } else {
    equipment(m, p)
    finishPaint(m, p, i === 0)
  }
  cache.set(key, m)
  return m.clone()
}
export function ghostBike(p: RiderProfile) {
  const base = model(p, 2).children[0] as T.Mesh
  return new T.Mesh(
    base.geometry,
    new T.MeshBasicMaterial({
      color: 0x61ffef,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    }),
  )
}
export function display(p: RiderProfile) {
  const m = model(p, 0)
  rig(m)(0, 0, 12, 0)
  return m
}
function contactShadow() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.scale(1, 2)
  const shade = ctx.createRadialGradient(64, 64, 5, 64, 64, 64)
  shade.addColorStop(0, '#000000d5')
  shade.addColorStop(0.72, '#0000008c')
  shade.addColorStop(1, '#00000000')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 128, 128)
  const plane = new T.Mesh(
    new T.PlaneGeometry(1.34, 2.77),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.position.y = 0.029
  return plane
}
const blob = contactShadow()
export function bike(r: Racer) {
  const group = new T.Group(),
    root = new T.Group(),
    mirror = model(r.p, 2)
  mirror.scale.y = -1
  group.add(mirror)
  group.add(root, blob.clone())
  let pose: ReturnType<typeof rig> | undefined
  let level = -1,
    m: T.Group
  function move(distance: number, quality: number, wet: boolean) {
    mirror.visible = wet && distance < 38 && quality > 0
    mirror.rotation.z = r.lean
    const i =
      distance === 0
        ? 0
        : distance < (quality === 2 ? 13 : quality === 1 ? 6 : 3)
          ? 1
          : 2
    if (level !== i) {
      root.clear()
      m = model(r.p, i)
      root.add(m)
      pose = i === 2 ? undefined : rig(m)
      level = i
    }
    root.rotation.z = -r.lean
    root.position.y = 0.076 * (1 - Math.cos(r.lean))
    if (i === 2) return
    const part = (s: string) => m.getObjectByName(s)!
    for (const n of ['Front', 'Rear']) part(n).rotation.x = -r.d / 0.32
    // The bodywork is mounted to the sprung chassis. The wheels remain on the road.
    for (const name of ['Frame', 'Body']) {
      const frame = part(name)
      frame.rotation.x = -r.load * 0.043
      frame.position.y = -r.load * 0.021
    }
    const forks = part('Fork')
    forks.position.y = -Math.max(0, r.load) * 0.014
    forks.rotation.y = -r.dx * 0.012
    pose?.(r.lean, r.load, r.v, r.d)
  }
  return { group, move }
}
