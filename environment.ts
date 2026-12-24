import * as T from 'three'
import { atmosphere, mountainRock, vegetation, racingLine } from './landscape'
import { spectators } from './grandstands'
import { pos, yaw, L, bend, active, verges } from './track'
function texture(
  draw: (c: CanvasRenderingContext2D) => void,
  w = 512,
  h = 512,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  return t
}
export function studio() {
  const scene = new T.Scene()
  const env = texture((c) => {
    c.fillStyle = '#1b2233'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : '#7199be'
      c.fillRect(i * 64, 65, i % 2 ? 25 : 5, 172)
    }
  })
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
  scene.background = new T.Color(0x080b16)
  scene.fog = new T.Fog(0x090b17, 4, 11)
  const platform = new T.Mesh(
    new T.CylinderGeometry(2.42, 2.46, 0.11, 96),
    new T.MeshStandardMaterial({
      color: 0x282e42,
      metalness: 0.6,
      roughness: 0.36,
    }),
  )
  platform.position.y = -0.055
  scene.add(platform)
  for (const [r, color] of [
    [2.39, 0x26ffee],
    [2.25, 0x313d53],
    [1.68, 0x424862],
  ]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(r, 0.008, 6, 128),
      new T.MeshBasicMaterial({ color }),
    )
    ring.rotation.x = Math.PI / 2
    scene.add(ring)
  }
  const shade = new T.Mesh(
    new T.PlaneGeometry(1.48, 2.67),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: texture((c) => {
        const grad = c.createRadialGradient(256, 256, 12, 256, 256, 256)
        grad.addColorStop(0, '#000000fc')
        grad.addColorStop(1, '#00000000')
        c.fillStyle = grad
        c.fillRect(0, 0, 512, 512)
      }),
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.y = 0.003
  scene.add(shade)
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20
    const stripe = new T.Mesh(
      new T.BoxGeometry(0.016, 5, 0.02),
      new T.MeshBasicMaterial({ color: i % 5 === 0 ? 0xff2856 : 0x205361 }),
    )
    stripe.position.set(Math.sin(a) * 5.5, 2, Math.cos(a) * 5.5)
    scene.add(stripe)
  }
  const lamp = new T.DirectionalLight(0xfffaff, 3.8)
  lamp.position.set(1, 4, 3)
  scene.add(lamp, new T.HemisphereLight(0xd0dcff, 0x787284, 1.3))
  for (const s of [-1, 1]) {
    const light = new T.PointLight(s < 0 ? 0xff2545 : 0x28efff, 14, 7)
    light.position.set(s * 2, 1.4, 1)
    scene.add(light)
  }
  return scene
}
const looks = [
  [0x6ab3ed, 0xffe6c6, 0xffdca8, 2.65],
  [0x1b72c7, 0xf0f6ff, 0xfffaf0, 3.2],
  [0x424a81, 0xffbd83, 0xffb467, 2.45],
  [0x515e72, 0xb3bac3, 0xd7e3ff, 1.12],
]
// The same surface is used by every venue. Preload it while the garage is visible.
const asphalt = new T.TextureLoader().load('./asphalt.png')
asphalt.colorSpace = T.SRGBColorSpace
asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping
asphalt.anisotropy = 4

export function circuit() {
  const scene = new T.Scene(),
    sky = new T.Mesh(
      new T.SphereGeometry(680, 36, 32),
      new T.MeshBasicMaterial({
        side: T.BackSide,
        vertexColors: true,
        fog: false,
      }),
    )
  scene.add(sky)
  const sun = new T.DirectionalLight(0xffffff, 3),
    hemi = new T.HemisphereLight(0xe4efff, 0x928878, 1.24)
  scene.add(sun, sun.target, hemi)
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -22,
    right: 22,
    top: 22,
    bottom: -22,
    far: 130,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.018
  const widthAt = verges()
  const { theme, title } = active
  const desert = theme === 'desert',
    dry = theme === 'dry'
  const grass = desert
    ? 0xcbb07f
    : dry
      ? 0x8e9444
      : theme === 'plain'
        ? 0x709646
        : 0x568538
  const kerb = theme === 'plain' ? 0x256ebb : desert ? 0x8c2146 : 0xda2332
  // Keep the pit complex on the straight, clear of the first and last turns.
  const pitEnd = (side: number) => {
    let d = 0
    const cap = side < 0 ? 168 : 264
    while (
      d < cap &&
      Math.abs(bend((d + 12) * side)) < 0.004 &&
      widthAt((d + 12) * side, 1) > 30
    )
      d += 12
    return side * d
  }
  const pitStart = pitEnd(-1),
    pitStop = pitEnd(1)
  const floor = new T.Mesh(
    new T.PlaneGeometry(4000, 4000),
    new T.MeshStandardMaterial({ color: grass }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -10
  scene.add(floor)
  let seed = 381 + L
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const road = new T.MeshStandardMaterial({
    map: asphalt,
    side: T.DoubleSide,
    bumpMap: asphalt,
    bumpScale: 0.018,
  })
  const cloud = texture(
    (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256)
      g.addColorStop(0, '#67798d')
      g.addColorStop(0.48, '#d9e2ea')
      g.addColorStop(1, '#494c53')
      c.fillStyle = g
      c.fillRect(0, 0, 512, 256)
      for (let i = 0; i < 60; i++) {
        c.fillStyle = '#283948'
        c.fillRect(rand() * 512, 106 + rand() * 22, rand() * 17, 34)
      }
    },
    512,
    256,
  )
  cloud.mapping = T.EquirectangularReflectionMapping
  // Permanent mountain ridges around the valley.
  const hills = new T.Group()
  const mountainTexture = mountainRock()
  const ridges: T.MeshBasicMaterial[] = []
  for (let n = 0; n < 3; n++) {
    const radius = 552 - 105 * n
    const rockUV: number[] = []
    const ridgePts: number[] = [],
      indices: number[] = [],
      hues: number[] = []
    const tint = new T.Color(
      (desert
        ? [0xd0b693, 0xba9971, 0xa68b68]
        : [0x97a4b7, 0x748a92, 0x657163])[n],
    )
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2
      const peak =
        87 -
        32 * n +
        14 * Math.sin(a * 7 + n * 4) +
        7 * Math.cos(a * 17 - n) +
        4 * Math.sin(a * 44) +
        1.4 * rand()
      for (let k = 0; k <= 4; k++) {
        const r = radius - 13 * (4 - k) + 4 * Math.cos(a * 33)
        const height = desert
          ? 0.095
          : theme === 'plain'
            ? 0.13
            : theme === 'alpine'
              ? 1.8
              : theme === 'coast'
                ? 0.28
                : 1
        const h = -20 + ((peak * height + 20) * k) / 4
        rockUV.push(i / 120 + Math.sin(k + i * 0.035) * 0.018, k / 4)
        ridgePts.push(Math.sin(a) * r, h, Math.cos(a) * r)
        const col = tint
          .clone()
          .multiplyScalar(0.82 + 0.16 * Math.cos(a * 35 + n) + 0.1 * rand())
        col.lerp(new T.Color(0xcdc6ba), 0.53 * (1 - k / 4))
        hues.push(...col.toArray())
        if (i && k) {
          const q = i * 5 + k
          indices.push(q - 6, q - 5, q - 1, q - 1, q - 5, q)
        }
      }
    }
    const mountain = new T.BufferGeometry()
    mountain.setAttribute('position', new T.Float32BufferAttribute(ridgePts, 3))
    mountain.setAttribute('color', new T.Float32BufferAttribute(hues, 3))
    mountain.setAttribute('uv', new T.Float32BufferAttribute(rockUV, 2))
    mountain.setIndex(indices)
    const m = new T.MeshBasicMaterial({
      map: mountainTexture,
      side: T.DoubleSide,
      vertexColors: true,
      fog: desert || theme === 'plain',
    })
    ridges.push(m)
    hills.add(new T.Mesh(mountain, m))
  }
  scene.add(hills)
  const daylight = atmosphere(hills)
  if (!desert) vegetation(scene, widthAt)
  racingLine(scene)
  scene.environment = cloud
  scene.environmentIntensity = 0.34
  const grain = texture((c) => {
    c.fillStyle = '#dedede'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 80000; i++) {
      c.fillStyle = rand() < 0.52 ? '#3128172c' : '#ffffff53'
      c.fillRect(rand() * 512, rand() * 512, 1 + rand() * 3, 1 + rand() * 3)
    }
  })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  function band(a: number, b: number, color: number, h = 0, skip = 0) {
    const xyz: number[] = [],
      uv: number[] = []
    for (let i = 0; i < L; i += 3) {
      if (skip && Math.floor(i / skip) % 2) continue
      for (const [d, x] of [
        [i, a],
        [i + 3, a],
        [i, b],
        [i, b],
        [i + 3, a],
        [i + 3, b],
      ]) {
        const at = Math.min(d, L)
        const offset =
          Math.sign(x) * Math.min(Math.abs(x), Math.max(10, widthAt(at, x)))
        xyz.push(...pos(at, offset, h).toArray())
        uv.push(x / 6, at / 9)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    const mesh = new T.Mesh(
      g,
      color
        ? new T.MeshStandardMaterial({
            color,
            side: T.DoubleSide,
            map: Math.abs(a) >= 8 ? grain : null,
          })
        : road,
    )
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  band(-7, 7, 0)
  for (const s of [-1, 1]) {
    band(s * 6.82, s * 7, 0xffffff, 0.01)
    band(s * 7, s * 8, kerb)
    band(s * 7, s * 8, 0xefefea, 0.014, 3)
    band(
      s * 8,
      s * 10,
      desert ? 0x59689e : theme === 'coast' ? 0x1e7aaf : 0x328c84,
    )
    band(s * 10, s * 16, 0xd6b682)
    band(s * 16, s * 52, grass, -0.23)
    band(s * 5.7, s * 5.8, 0xf3eddb, 0.01, 12)
    band(s * 8.01, s * 8.13, 0xecefe7, 0.013)
    band(s * 9.58, s * 9.84, 0x203e6e, 0.018)
    band(s * 9.84, s * 10, 0xffffff, 0.018)
    band(s * 13.2, s * 13.4, 0x96846a, 0.011, 9)
  }
  const instances = new Map<
    string,
    {
      mat: T.Material
      shape: T.BufferGeometry
      items: T.Matrix4[]
      colors: T.Color[]
    }
  >()
  function block(
    d: number,
    x: number,
    h: number,
    w: number,
    y: number,
    z: number,
    color: number,
    kind = 'box',
  ) {
    const sector = kind + Math.floor(d / 192)
    if (!instances.has(sector)) {
      const glazed = kind === 'glass'
      instances.set(sector, {
        mat: new T.MeshStandardMaterial(
          glazed
            ? {
                metalness: 0.67,
                roughness: 0.18,
                envMap: cloud,
                envMapIntensity: 1.55,
              }
            : { roughness: 0.81 },
        ),
        shape:
          kind === 'tree'
            ? new T.SphereGeometry(0.55, 8, 6)
            : new T.BoxGeometry(),
        items: [],
        colors: [],
      })
    }
    const batch = instances.get(sector)!,
      o = new T.Object3D()
    o.position.copy(pos(d, x, h))
    o.rotation.y = yaw(d)
    o.scale.set(w, y, z)
    o.updateMatrix()
    batch.items.push(o.matrix)
    batch.colors.push(new T.Color(color))
  }
  for (let i = 0; i < L; i += 6)
    for (const s of [-1, 1]) {
      const x = s * 15.3
      block(i, x, 0.62, 0.44, 1.24, 6.6, i % 30 === 0 ? 0xf9f8ee : 0x22448a)
      block(i, x, 1.25, 0.48, 0.09, 6.6, 0xbcc4cc)
      block(i, x, 2.38, 0.074, 2.36, 0.083, 0x3f4950)
      if (i > 285 && i < L - 210) {
        block(i, x, 3.54, 0.038, 0.045, 6.54, 0x4f565f)
        block(i, x, 2.68, 0.04, 0.034, 6.54, 0x535f64)
        if (i % 24 === 0) {
          for (const z of [-6, 0, 6]) {
            block(i + z, x, 1.51, 0.06, 0.025, 6.51, 0x444e5e)
            block(i + z, x, 2.1, 0.06, 0.022, 6.51, 0x444e5e)
          }
        }
        if (i % 132 === 0 && widthAt(i, s) > 41) {
          const offset = s * 36
          block(i, offset, 2.3, 4, 4.6, 11, 0xdfdace)
          block(i, offset, 4.7, 4.6, 0.24, 11.5, 0xcacdd2)
          block(i, offset - s * 2.03, 3, 0.08, 1.5, 9.5, 0x253346)
          for (let j = -5; j <= 5; j += 2)
            block(i + j, offset - s * 2.12, 3, 0.1, 1.56, 0.09, 0xf3efe4)
        }
      }
      if (i % 180 === 0) {
        block(i, x, 7, 0.21, 14, 0.21, 0x707781)
        block(i, x, 14, 0.56, 2, 4.7, 0x354459)
        for (let j = 0; j < 5; j++)
          for (let k = 0; k < 2; k++)
            block(
              i + j * 0.9 - 1.8,
              x - s * 0.3,
              13.55 + k * 0.9,
              0.12,
              0.65,
              0.76,
              0xffffd6,
            )
      }
    }
  // Marshals and observation huts
  for (let i = 325; i < L - 180; i += 154) {
    const s = bend(i) < 0 ? 1 : -1
    block(i, s * 17.65, 2.78, 3.25, 0.18, 4, 0xe05a23)
    for (const j of [-1.6, 1.6])
      block(i + j, s * 18.6, 1.32, 0.21, 2.9, 0.22, 0x1d2b37)
    for (const j of [-0.65, 0.65]) {
      block(i + j, s * 16.88, 1.26, 0.41, 0.83, 0.5, 0xff5605)
      block(i + j, s * 16.88, 1.84, 0.32, 0.32, 0.32, 0xfffffa, 'tree')
      block(i + j, s * 16.88, 1.43, 0.44, 0.12, 0.52, 0xfffbef)
    }
  }
  for (let i = pitStart - 6; i <= pitStop + 6; i += 6) {
    block(i, 23, 4, 11, 8, 6, 0xcccbbe)
    block(i, 17.4, 5.9, 0.45, 2.2, 5.7, 0x497491, 'glass')
    for (let n = 0; n < 3; n++)
      block(i, 17.07, 6.98 + n * 0.16, 0.28, 0.052, 6, 0x233349)
    block(i, 16.75, 4.32, 0.42, 0.18, 6, 0xc0c7d2)
    if (i % 18 === 0) {
      block(i, 20.5, 8.48, 2.6, 0.97, 2.15, 0x596370)
      block(i, 20.5, 8.97, 2.7, 0.08, 2.22, 0xc5c9cc)
    }
    block(i, 17.4, 1.8, 0.46, 3.6, 5.4, 0x444953)
    block(i, 22, 8, 12, 0.44, 6, 0xe4e7df)
  }
  const animateFans = spectators(scene, block, rand, widthAt, pitStart, pitStop)
  block(37, 23, 13, 8, 17, 10, 0xdddede)
  block(37, 23, 20, 10, 4, 12, 0x49768a, 'glass')
  for (let n = 0; n < 7; n++)
    block(31 + n * 2, 17.85, 20, 0.17, 4.2, 0.09, 0xaeafb5)
  for (const z of [-0.46, 0.46]) {
    for (let i = 0; i < 22; i++)
      block(
        -6.48 - i * 3,
        ((i % 3) - 1) * 3 + z * 1.76,
        0.025,
        0.096,
        0.012,
        1,
        0xf5f2e9,
      )
  }
  for (const h of [11, 14, 17, 22]) {
    block(37, 23, h, 11, 0.27, 13, 0xe3e6e9)
    block(37, 18.86, h - 1.42, 0.25, 1.96, 9.5, 0x26374d)
  }
  for (const i of [35, 37, 39]) {
    block(i, 23, 24, 0.09, 6, 0.09, 0xbcc4cc)
    block(i, 23, 27, 0.19, 0.3, 0.19, 0xec1716)
  }
  block(37, 23, 22.64, 4, 1.4, 8, 0x30363c)
  for (let i = 0; i < 22; i++)
    block(-6 - i * 3, ((i % 3) - 1) * 3, 0.024, 1.73, 0.012, 0.16, 0xffffff)
  for (let i = 0; i < 28; i++)
    block((i % 2) * 0.5, i * 0.5 - 6.75, 0.026, 0.5, 0.015, 0.5, 0xffffff)
  for (const s of [-1, 1]) block(0, s * 13, 3, 0.42, 7, 0.55, 0x343d46)
  block(0, 0, 7, 27, 1.86, 0.55, 0x162236)
  for (let i = 0; i < L; i += 48)
    if (Math.abs(bend(i + 70)) > 0.013 && Math.abs(bend(i)) < 0.003) {
      const s = -Math.sign(bend(i + 70))
      for (let a = 0; a < 3; a++)
        block(i + a * 9, s * 10, 1, 0.28, 2, 1, 0xf35530)
    }
  for (const batch of instances.values()) {
    const mesh = new T.InstancedMesh(batch.shape, batch.mat, batch.items.length)
    batch.items.forEach((v, i) => {
      mesh.setMatrixAt(i, v)
      mesh.setColorAt(i, batch.colors[i])
    })
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const sign = new T.Mesh(
    new T.PlaneGeometry(24, 1.8),
    new T.MeshBasicMaterial({
      map: texture(
        (c) => {
          c.fillStyle = '#111527'
          c.fillRect(0, 0, 1024, 80)
          c.fillStyle = 'white'
          c.font = 'italic 900 53px Arial'
          c.textAlign = 'center'
          c.fillText('MOTO NEON     /     ' + title.toUpperCase(), 512, 60, 980)
        },
        1024,
        80,
      ),
    }),
  )
  sign.position.copy(pos(-0.32, 0, 7))
  sign.rotation.y = yaw(0)
  scene.add(sign)
  const rainGeo = new T.BufferGeometry(),
    lines = []
  for (let i = 0; i < 1000; i++) {
    const x = rand() * 25 - 12.5,
      y = rand() * 14,
      z = rand() * 28 - 14
    lines.push(x, y, z, x + 0.022, y - 0.23, z)
  }
  rainGeo.setAttribute('position', new T.Float32BufferAttribute(lines, 3))
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({
      color: 0xeef6ff,
      transparent: true,
      opacity: 0.42,
    }),
  )
  scene.add(rain)
  const sprayPos = new Float32Array(22 * 18 * 3)
  const sprayGeometry = new T.BufferGeometry()
  sprayGeometry.setAttribute('position', new T.BufferAttribute(sprayPos, 3))
  const spray = new T.Points(
    sprayGeometry,
    new T.PointsMaterial({
      color: 0xeceffd,
      size: 0.16,
      map: texture(
        (c) => {
          const g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
          g.addColorStop(0, '#fff')
          g.addColorStop(1, '#ffffff00')
          c.fillStyle = g
          c.fillRect(0, 0, 64, 64)
        },
        64,
        64,
      ),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  )
  spray.frustumCulled = false
  scene.add(spray)
  const dustArray = new Float32Array(22 * 12 * 3)
  const dustGeometry = new T.BufferGeometry()
  dustGeometry.setAttribute('position', new T.BufferAttribute(dustArray, 3))
  const dust = new T.Points(
    dustGeometry,
    new T.PointsMaterial({
      color: 0xe9c898,
      map: spray.material.map,
      transparent: true,
      size: 0.68,
      opacity: 0.42,
      depthWrite: false,
    }),
  )
  dust.frustumCulled = false
  scene.add(dust)
  let mode = 1
  function weather(i: number) {
    mode = i
    ridges.forEach((m) =>
      m.color.set([0xffecdf, 0xffffff, 0xfcaf94, 0x808d9b][i]),
    )
    daylight(i)
    const [top, bottom, light, intensity] = looks[i]
    const colors = []
    for (let n = 0; n < sky.geometry.attributes.position.count; n++) {
      colors.push(
        ...new T.Color(bottom)
          .lerp(
            new T.Color(top),
            Math.min(
              1,
              Math.max(0, sky.geometry.attributes.position.getY(n) / 280),
            ),
          )
          .toArray(),
      )
    }
    sky.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    scene.fog = new T.FogExp2(bottom, i === 3 ? 0.006 : 0.0029)
    sun.color.set(light)
    sun.intensity = intensity
    rain.visible = spray.visible = i === 3
    road.roughness = rain.visible ? 0.17 : 0.91
    road.color.set(rain.visible ? 0x939fae : 0xfafafa)
    road.envMap = rain.visible ? cloud : null
    road.envMapIntensity = 0.74
    road.transparent = rain.visible
    road.opacity = rain.visible ? 0.83 : 1
    road.needsUpdate = true
  }
  function update(
    p: T.Vector3,
    t: number,
    field: { d: number; x: number; v: number; done: number }[],
  ) {
    let count = 0
    for (const r of field) {
      if (r.done || r.v < 5 || Math.abs(r.x) < 7.96 || mode === 3) continue
      for (let j = 0; j < 12; j++) {
        const f = (t * 2.35 + j * 0.381) % 1
        pos(
          r.d - 0.8 - f * Math.min(5, r.v * 0.27),
          r.x + 0.58 * f * Math.sin(j * 27),
          0.12 + f * 0.68,
        ).toArray(dustArray, count * 3)
        count++
      }
    }
    dust.visible = count > 0
    dustGeometry.setDrawRange(0, count)
    if (count) dustGeometry.attributes.position.needsUpdate = true
    animateFans(t, p)
    hills.position.set(p.x, 0, p.z)
    if (mode === 3) {
      field.forEach((r, i) => {
        for (let j = 0; j < 18; j++) {
          const f = (t * 2.7 + j * 0.381 + i) % 1
          const point = pos(
            r.d - 1 - f * 4,
            r.x + f * Math.sin(j * 71) * 0.81,
            r.v > 8 && !r.done ? f * 0.89 : -20,
          )
          point.toArray(sprayPos, (i * 18 + j) * 3)
        }
      })
      sprayGeometry.attributes.position.needsUpdate = true
    }
    sky.position.copy(p)
    rain.position.copy(p)
    rain.position.y -= ((t * 12) % 4) + 4
    sun.position
      .copy(p)
      .add(new T.Vector3(mode === 0 ? -38 : 35, [22, 49, 12, 34][mode], -17))
    sun.target.position.copy(p)
  }
  function dispose() {
    // Rider models have been detached by the caller and can be reused.
    const resources = new Set<{ dispose(): void }>()
    if (scene.environment) resources.add(scene.environment)
    scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) resources.add(o)
      if (
        !(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points)
      )
        return
      resources.add(o.geometry)
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(mat)
        for (const value of Object.values(mat))
          if (value instanceof T.Texture && value !== asphalt)
            resources.add(value)
      }
    })
    for (const resource of resources) resource.dispose()
    sun.shadow.dispose()
    scene.clear()
  }
  return { scene, update, weather, sun, dispose }
}
