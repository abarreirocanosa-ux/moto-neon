import * as T from 'three'
import { pos, bend, L, active, type Verge } from './track'

function canvasMap(
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
function generator(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const rng = generator(731)
const table = Float32Array.from({ length: 65536 }, rng)
const smooth = (t: number) => t * t * (3 - 2 * t)
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j)
  const s = (j & 255) << 8,
    t = ((j + 1) & 255) << 8,
    a = i & 255,
    b = (i + 1) & 255
  return (
    (table[s + a] * (1 - u) + table[s + b] * u) * (1 - v) +
    (table[t + a] * (1 - u) + table[t + b] * u) * v
  )
}
function fbm(x: number, y: number) {
  let strength = 0.516,
    sum = 0
  for (let i = 0; i < 5; i++) {
    sum += noise(x, y) * strength
    strength *= 0.5
    x = x * 2 + 71.2
    y = y * 2 + 31.7
  }
  return sum
}
// Continuous, tileable noise around the horizon. Change the sun and cloud
// tint without building the sky texture again on every race restart.
export function atmosphere(hills: T.Group) {
  const clouds = canvasMap(2048, 384, (c) => {
    const data = c.createImageData(2048, 384)
    for (let y = 0; y < 384; y++)
      for (let x = 0; x < 2048; x++) {
        const i = (y * 2048 + x) * 4,
          h = 1 - y / 384
        const u = x / 8,
          v = 12 / (h + 0.08)
        const cloud = fbm(u, v)
        const d = fbm(u + 0.024, v - 0.082) - cloud
        const shade = Math.min(255, 215 + d * 390 + (cloud - 0.46) * 52)
        data.data.set(
          [
            shade,
            Math.min(255, shade + 7),
            Math.min(255, shade + 14),
            Math.round(
              230 *
                Math.min(1, Math.max(0, (cloud - 0.475) * 6)) *
                Math.min(1, h * 5, (1 - h) * 6),
            ),
          ],
          i,
        )
      }
    c.putImageData(data, 0, 0)
  })
  const sky = new T.MeshBasicMaterial({
    map: clouds,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const ring = new T.Mesh(
    new T.CylinderGeometry(598, 598, 415, 128, 1, true),
    sky,
  )
  ring.position.y = 207
  ring.renderOrder = -5
  hills.add(ring)
  const glow = canvasMap(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.088, '#fff')
    g.addColorStop(0.105, '#fff9b699')
    g.addColorStop(0.28, '#ffb56644')
    g.addColorStop(1, '#ffb56600')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
  })
  const disc = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      fog: false,
    }),
  )
  disc.scale.setScalar(182)
  hills.add(disc)
  return (i: number) => {
    sky.color.set([0xffedd7, 0xffffff, 0xffb48a, 0x646e81][i])
    sky.opacity = i === 3 ? 0.92 : 0.82
    disc.visible = i !== 3
    disc.position
      .set(i === 0 ? -38 : 35, [22, 49, 12, 34][i], -17)
      .setLength(585)
  }
}
export function mountainRock() {
  const tex = canvasMap(768, 256, (c) => {
    const img = c.createImageData(768, 256)
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 768; i++) {
        const a = i / 3,
          b = j * 0.052 + noise(a * 0.125, j * 0.023)
        const f = fbm(a, b),
          shade = Math.round(163 + f * 89 + noise(a * 3, b * 4) * 36)
        const at = (j * 768 + i) * 4
        img.data[at] = shade
        img.data[at + 1] = shade
        img.data[at + 2] = shade
        img.data[at + 3] = 255
      }
    c.putImageData(img, 0, 0)
  })
  tex.wrapS = T.RepeatWrapping
  return tex
}
// A pine is made of forked branches with crossing sprays of foliage.
// All nearby trees share one cutout texture, sorted into spatial batches.
export function vegetation(scene: T.Scene, widthAt: Verge) {
  const rand = generator(2881 + L)
  const leaves = canvasMap(384, 384, (c) => {
    for (let layer = 0; layer < 75; layer++) {
      const a = rand() * 6.283,
        r = Math.sqrt(rand()) * 144
      const x = 192 + Math.cos(a) * r,
        y = 191 + Math.sin(a) * r * 0.91
      const light = 42 + layer * 0.69 + (191 - y) * 0.23
      for (let k = 0; k < 220; k++) {
        const angle = rand() * 6.283,
          dist = Math.pow(rand(), 0.75) * 51
        const px = x + Math.sin(angle) * dist,
          py = y + Math.cos(angle) * dist * 0.77
        const lit = light + (y - py) * 1.1 + rand() * 53
        c.fillStyle = 'rgb(' + lit * 0.85 + ',' + lit + ',' + lit * 0.52 + ')'
        c.fillRect(px, py, rand() * 8 + 1, rand() * 6 + 1)
      }
    }
  })
  const mats = [
    new T.MeshStandardMaterial({ color: 0x594237, roughness: 0.98 }),
    new T.MeshBasicMaterial({
      map: leaves,
      alphaTest: 0.42,
      side: T.DoubleSide,
    }),
  ]
  const shapes = [
    new T.CylinderGeometry(0.41, 0.55, 1, 6),
    new T.PlaneGeometry(1, 1),
  ]
  const groups = new Map<
    number,
    { items: T.Matrix4[]; tints: T.Color[]; type: number }
  >()
  const obj = new T.Object3D()
  function add(type: number, d: number, tint: number) {
    const key = 2 * Math.floor(d / 240) + type
    if (!groups.has(key)) groups.set(key, { items: [], tints: [], type })
    const batch = groups.get(key)!
    obj.updateMatrix()
    batch.items.push(obj.matrix.clone())
    batch.tints.push(new T.Color(tint))
  }
  function stem(d: number, a: T.Vector3, b: T.Vector3, w: number) {
    obj.position.lerpVectors(a, b, 0.5)
    obj.scale.set(w, a.distanceTo(b), w)
    obj.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      b.clone().sub(a).normalize(),
    )
    add(0, d, 0xffffff)
  }
  for (let d = 291; d < L - 215; d += 7 + rand() * 7)
    for (const side of [-1, 1]) {
      const width = widthAt(d, side)
      if (width < 35 || (active.theme === 'coast' && side < 0)) continue
      const root = pos(
          d,
          side * (30 + rand() * Math.min(14, width - 34)),
          -0.45,
        ),
        h =
          (4 + rand() * 6) *
          (active.theme === 'tropical'
            ? 1.32
            : active.theme === 'plain'
              ? 0.68
              : 1)
      const top = root
        .clone()
        .add(new T.Vector3(0.9 - rand(), h * 0.72, 0.9 - rand()))
      stem(d, root, top, h * 0.053)
      for (let i = 0; i < 4; i++) {
        const a = i * 2.39 + rand() * 0.78,
          reach = (i === 3 ? 0.056 : 0.36) * h
        const p = top
          .clone()
          .add(
            new T.Vector3(
              Math.cos(a) * reach,
              (i === 3 ? 0.44 : 0.2 + rand() * 0.16) * h,
              Math.sin(a) * reach,
            ),
          )
        stem(d, top, p, h * 0.026)
        for (let j = 0; j < 3; j++) {
          obj.position.copy(p)
          obj.rotation.set(
            0.16 + rand() * 0.44,
            (j * Math.PI) / 3 + a,
            rand() * 0.3 - 0.15,
            'YXZ',
          )
          obj.scale.set(
            h * (0.64 + rand() * 0.35),
            h * (0.41 + rand() * 0.23),
            1,
          )
          add(1, d, [0xd2ddc7, 0xe3ede0, 0xbed0c2, 0xffffee][i])
        }
      }
      for (let k = 0; k < 6; k++) {
        obj.position.copy(
          pos(d + rand() * 6, side * (18 + rand() * 11), rand() * 0.4),
        )
        obj.scale.set(2 + rand() * 3, 1 + rand() * 2, 1)
        obj.rotation.set(0, rand() * Math.PI, 0)
        add(1, d, 0xd2c98e)
      }
    }
  for (const { items, tints, type } of groups.values()) {
    const mesh = new T.InstancedMesh(shapes[type], mats[type], items.length)
    items.forEach((v, i) => {
      mesh.setMatrixAt(i, v)
      mesh.setColorAt(i, tints[i])
    })
    scene.add(mesh)
  }
}
export function racingLine(scene: T.Scene) {
  const coords: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const trace = canvasMap(256, 512, (c) => {
    const rand = generator(343)
    for (let i = 0; i < 290; i++) {
      const x = (rand() + rand() + rand()) * 85
      c.fillStyle = 'rgba(12,14,18,' + (0.02 + rand() * 0.07) + ')'
      const y = rand() * 512
      c.fillRect(x, y, rand() * 5 + 0.8, 266)
      c.fillRect(x, y - 512, rand() * 5 + 0.8, 266)
    }
  })
  trace.wrapT = T.RepeatWrapping
  const path = Array.from({ length: L }, (_, d) =>
    T.MathUtils.clamp(
      bend(d) * 295 - bend(d + 57) * 155 - bend(d - 60) * 148,
      -4.9,
      4.9,
    ),
  )
  for (let step = 0; step < L + 3; step += 3) {
    const i = Math.min(step, L)
    let x = 0
    for (let j = -30; j <= 30; j += 3) x += path[(i + j + L) % L] / 21
    const k = coords.length / 3
    for (const sign of [-1, 1]) {
      coords.push(...pos(i, x + sign * 1.77, 0.013).toArray())
      uv.push((sign + 1) * 0.5, i / 24)
    }
    if (i > 0) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map: trace,
      transparent: true,
      depthWrite: false,
      opacity: 0.24,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.renderOrder = 1
  scene.add(mesh)
}
