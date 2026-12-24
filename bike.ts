import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { equipment, rig } from './equipment'
import { finishPaint } from './livery'
import { type Racer, type RiderProfile } from './race'
const sources: T.Group[] = []
const loader = new GLTFLoader()
export async function fetchModel(i: number) {
  sources[i] = (await loader.loadAsync('./models/moto' + i + '.glb')).scene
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
function decal(number: string) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 164
  const g = c.getContext('2d')!
  g.font = 'italic 1000 146px Arial'
  g.lineWidth = 16
  g.strokeStyle = '#111123'
  g.textAlign = 'center'
  g.strokeText(number, 125, 133)
  g.fillStyle = 'white'
  g.fillText(number, 125, 133)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return new T.Mesh(
    new T.PlaneGeometry(0.2, 0.128),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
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
  const m = sources[i].clone(),
    brand = p.brand,
    paint = p.paint
  const colors: typeof palettes = {
    ...palettes,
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
    if (
      o.parent?.name === 'Frame' &&
      ['Paint', 'Flash', 'Carbon', 'Visor'].includes(name)
    ) {
      const geo = o.geometry.clone(),
        a = geo.attributes.position
      for (let j = 0; j < a.count; j++) {
        const z = a.getZ(j),
          y = a.getY(j)
        if (z < 0 && y > 0.38) {
          const f = Math.min(1, -z * 2)
          a.setX(j, a.getX(j) * (1 + [0, 0.09, -0.09, 0.06, -0.035][brand] * f))
          a.setY(j, y + [0, -0.055, 0.046, -0.024, 0.022][brand] * f * f)
        }
      }
      geo.computeVertexNormals()
      o.geometry = geo
    }
    if (i === 2) {
      const g = o.geometry.toNonIndexed().applyMatrix4(o.matrixWorld)
      const c = new T.Color(color),
        rgb = []
      for (let j = 0; j < g.attributes.position.count; j++)
        rgb.push(c.r, c.g, c.b)
      g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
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
    const tag = decal(p.number)
    tag.position.set(
      0,
      0.944 + [0, -0.055, 0.046, -0.024, 0.022][brand],
      -0.975,
    )
    tag.rotation.set(0.91, Math.PI, 0)
    m.getObjectByName('Frame')!.add(tag)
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
  rig(m)(0, 0, 22, 0)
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
    const frame = part('Frame')
    frame.rotation.x = -r.load * 0.052
    frame.position.y = -r.load * 0.027
    const forks = part('Fork')
    forks.position.y = -Math.max(0, r.load) * 0.014
    forks.rotation.y = -r.dx * 0.012
    pose?.(r.lean, r.load, r.v, r.d)
  }
  return { group, move }
}
