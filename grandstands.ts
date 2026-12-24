import * as T from 'three'
import { pos, yaw, active, L, bend, type Verge } from './track'
type Block = (
  d: number,
  x: number,
  h: number,
  w: number,
  y: number,
  z: number,
  color: number,
  kind?: string,
) => void
const steel = 0x9ea5ae,
  dark = 0x273342,
  white = 0xf5f2e9
const shirts = [
  0xef2322, 0xf4ee14, 0x1e283a, 0x0052ba, 0xfcf7f4, 0xff6820, 0x128191,
  0x861520,
]
const skin = [0xb87149, 0xe29d6e, 0x855437, 0xf0b386]
const stripes = [
  ['#ee2029', '#ffd139', '#ee2029'],
  ['#2d9455', '#fff', '#df1934'],
  ['#2257b8', '#fff', '#de1a35'],
  ['#ff720a', '#102457', '#ff720a'],
]
function art(draw: (c: CanvasRenderingContext2D) => void, w = 768) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = 96
  draw(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide })
}
function print(text: string, bg: string, width = 768) {
  return art((c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, width, 96)
    c.fillStyle = width === 256 ? '#111' : 'white'
    c.font = 'italic 1000 68px Arial'
    c.textAlign = 'center'
    c.fillText(text, width / 2, 72, width - 18)
  }, width)
}
export function spectators(
  scene: T.Scene,
  block: Block,
  rand: () => number,
  widthAt: Verge,
  pitStart: number,
  pitStop: number,
) {
  const venue = active.title.toUpperCase()
  const box = new T.BoxGeometry(),
    head = new T.SphereGeometry(0.54, 6, 5),
    body = new T.LatheGeometry(
      [
        new T.Vector2(0.29, -0.5),
        new T.Vector2(0.39, -0.45),
        new T.Vector2(0.46, 0.19),
        new T.Vector2(0.48, 0.32),
        new T.Vector2(0.32, 0.435),
        new T.Vector2(0.207, 0.49),
      ],
      7,
    ),
    cap = new T.SphereGeometry(0.536, 6, 3, 0, Math.PI * 2, 0, 1.76).scale(
      1,
      1.56,
      1,
    ),
    limb = new T.CylinderGeometry(0.445, 0.515, 1, 5)
  const paint = new T.MeshStandardMaterial({ roughness: 0.88 })
  const flags = Array.from({ length: 4 }, () =>
    new T.PlaneGeometry(2.64, 1.51, 12, 2).translate(1.32, 0, 0),
  )
  const fabrics = stripes.map((colors) =>
    art(
      (c) =>
        colors.forEach((v, j) => {
          c.fillStyle = v
          c.fillRect(0, j * 32, 144, 32)
        }),
      144,
    ),
  )
  function flag(i: number, d: number, x: number, y: number) {
    block(d, x, y - 1.6, 0.059, 5, 0.059, white)
    const f = new T.Mesh(flags[i % 4], fabrics[(i + 1) % 4])
    f.position.copy(pos(d, x, y))
    f.rotation.y = yaw(d) - Math.sign(x) * 1.21
    scene.add(f)
  }
  const signs = [
    print(active.name.toUpperCase(), '#152348'),
    print(venue + '   /   2026', '#ce4713'),
    print('MOTO  NEON', '#cc143a'),
    print('GP    •    ' + active.gp.toUpperCase(), '#005aaf'),
  ]
  const posters = new Map<T.Material, T.Matrix4[]>()
  function billboard(
    d: number,
    x: number,
    y: number,
    w: number,
    h: number,
    a: number,
    mat: T.Material,
  ) {
    const o = new T.Object3D()
    o.position.copy(pos(d, x, y))
    o.rotation.y = yaw(d) + a
    o.scale.set(w, h, 1)
    o.updateMatrix()
    if (!posters.has(mat)) posters.set(mat, [])
    posters.get(mat)!.push(o.matrix)
  }
  const sectors: { mesh: T.InstancedMesh; limit: number }[] = []
  const waves: { mesh: T.InstancedMesh; phase: number }[] = []
  function terrace(
    start: number,
    count: number,
    side: number,
    rows: number,
    roof: boolean,
  ) {
    for (let chunk = 0; chunk < count; chunk += 5) {
      const batches = new Map<
        string,
        { matrices: T.Matrix4[]; colors: T.Color[]; geometry: T.BufferGeometry }
      >()
      function person(
        type: string,
        d: number,
        x: number,
        y: number,
        w: number,
        h: number,
        l: number,
        color: number,
        angle = 0,
      ) {
        if (!batches.has(type))
          batches.set(type, {
            matrices: [],
            colors: [],
            geometry:
              type === 'head'
                ? head
                : type === 'body'
                  ? body
                  : type === 'cap'
                    ? cap
                    : type === 'shoe' || type === 'jeans'
                      ? box
                      : limb,
          })
        const o = new T.Object3D()
        o.position.copy(pos(d, x, y))
        o.rotation.order = 'YXZ'
        o.rotation.y = yaw(d)
        o.rotation.x = angle
        o.scale.set(w, h, l)
        o.updateMatrix()
        const b = batches.get(type)!
        b.matrices.push(o.matrix)
        b.colors.push(new T.Color(color))
      }
      for (
        let section = chunk;
        section < Math.min(count, chunk + 5);
        section++
      ) {
        const d = start + section * 12,
          x = 18 * side,
          high = rows * 0.69 + 4.8
        if (widthAt(d, side) < 33) continue
        if (roof) {
          for (let offset = -5; offset < 6; offset += 3) {
            block(
              d + offset,
              side * 16.1,
              high - 0.48,
              0.175,
              0.94,
              0.13,
              steel,
            )
            block(d + offset, side * 23, high - 0.79, 13, 0.125, 0.11, dark)
          }
          block(d, side * 23, high, 14, 0.32, 12.05, 0xe7e6dd)
          block(d, side * 16.1, high - 0.32, 0.18, 0.61, 12, 0x16478c)
          block(d, side * 28, high * 0.5, 0.34, high, 0.34, steel)
          for (let j = -5; j < 6; j += 3)
            block(d + j, side * 23, high - 0.31, 12, 0.27, 0.12, 0x596370)
          for (let i = 0; i < 4; i++)
            block(
              d - 4.5 + i * 3,
              side * 16.35,
              high - 0.62,
              0.3,
              0.22,
              0.85,
              0xfdf6bf,
            )
        }
        for (let k = 0; k < rows; k++) {
          const bx = x + side * k * 0.92,
            base = 1.62 + k * 0.69
          block(d, bx, base * 0.5, 1, base, 12.1, 0x78818c)
          block(
            d,
            bx,
            base + 0.14,
            0.6,
            0.23,
            10.5,
            k % 2 ? 0x254284 : 0xc34c31,
          )
          block(d - 5.62, bx, base + 0.19, 1, 0.29, 0.8, 0xe2c887)
          const team = shirts[(section + Math.floor(k / 4)) % shirts.length]
          for (let j = 0; j < 14; j++) {
            if (rand() < 0.09) continue
            const sd = d - 4.84 + 0.744 * j + rand() * 0.07
            const tshirt =
              rand() > 0.41 ? shirts[Math.floor(rand() * shirts.length)] : team
            const face = skin[Math.floor(rand() * skin.length)],
              height = 0.48 + rand() * 0.17
            const h = base + 0.294 + height * 0.5
            person('body', sd, bx, h, 0.34, height, 0.47, tshirt)
            person(
              'head',
              sd,
              bx,
              h + height * 0.5 + 0.14,
              0.269,
              0.31,
              0.277,
              face,
            )
            person(
              'cap',
              sd,
              bx - side * 0.03,
              h + height * 0.5 + 0.244,
              0.32,
              0.107,
              0.262,
              rand() > 0.5 ? tshirt : dark,
            )
            person(
              'head',
              sd,
              bx - side * 0.119,
              h + height * 0.5 + 0.14,
              0.079,
              0.09,
              0.078,
              face,
            )
            for (const sideLeg of [-1, 1]) {
              const seat = sd + sideLeg * 0.113
              person(
                'jeans',
                seat,
                bx - side * 0.11,
                base + 0.304,
                0.39,
                0.135,
                0.158,
                dark,
              )
              person(
                'jeans',
                seat,
                bx - side * 0.29,
                base + 0.178,
                0.135,
                0.32,
                0.151,
                dark,
              )
              person(
                'shoe',
                seat,
                bx - side * 0.34,
                base + 0.048,
                0.24,
                0.086,
                0.129,
                white,
              )
              person(
                'sleeve',
                sd + sideLeg * 0.2,
                bx,
                h + height * 0.31,
                0.22,
                0.174,
                0.179,
                tshirt,
              )
            }
            if (rand() < 0.34) {
              for (const a of [-1, 1]) {
                const raised = rand() > 0.25
                person(
                  'arm' + (j % 3),
                  sd + a * 0.27,
                  bx - side * 0.063,
                  h + (raised ? 0.386 : 0.012),
                  0.113,
                  raised ? 0.49 : 0.31,
                  0.115,
                  face,
                  -a * (raised ? 0.36 : 0.6),
                )
              }
            } else {
              for (const a of [-1, 1]) {
                person(
                  'relaxed',
                  sd + a * 0.23,
                  bx - side * 0.06,
                  h - 0.041,
                  0.113,
                  0.36,
                  0.115,
                  face,
                )
                person(
                  'relaxed',
                  sd + a * 0.216,
                  bx - side * 0.176,
                  h - 0.18,
                  0.293,
                  0.11,
                  0.105,
                  face,
                )
              }
            }
          }
        }
        for (let l = 0; l < rows; l++)
          block(
            d - 5.62,
            side * (17.82 + l * 0.92),
            2.52 + l * 0.69,
            0.42,
            0.068,
            0.07,
            0xffcb37,
          )
        for (const level of [1.73, 2.52])
          block(d, side * 17, level, 0.056, 0.073, 12, steel)
        for (const j of [-5, -1, 3])
          block(d + j, side * 17, 1.6, 0.063, 2, 0.07, steel)
        billboard(
          d,
          side * 16.94,
          1.95,
          10.75,
          1.01,
          (-side * Math.PI) / 2,
          signs[section % 4],
        )
        if (section % 2 === 0) flag(section / 2, d, side * 17.14, 5.36)
      }
      for (const [name, b] of batches) {
        const mesh = new T.InstancedMesh(b.geometry, paint, b.matrices.length)
        b.matrices.forEach((v, i) => {
          mesh.setMatrixAt(i, v)
          mesh.setColorAt(i, b.colors[i])
        })
        mesh.computeBoundingSphere()
        scene.add(mesh)
        sectors.push({
          mesh,
          limit: name === 'body' ? 320 : name === 'head' ? 208 : 135,
        })
        if (name.startsWith('arm')) waves.push({ mesh, phase: rand() * 6.28 })
      }
    }
  }
  const bays = 1 + (pitStop - pitStart) / 12
  terrace(pitStart, bays, -1, 11, true)
  // Place stands outside the biggest bends and keep their footprints apart.
  const candidates = []
  for (let d = 220; d < L - 205; d += 6) {
    const k = bend(d)
    if (Math.abs(k) > 0.006) candidates.push({ d, k })
  }
  candidates.sort((a, b) => Math.abs(b.k) - Math.abs(a.k))
  const braking: number[] = []
  for (const { d, k } of candidates) {
    if (braking.some((t) => Math.abs(t - d) < 185)) continue
    braking.push(d)
    if (braking.length <= 7)
      terrace(d - 48, 9, -Math.sign(k), 8, braking.length % 3 === 0)
  }
  const garage = Array.from({ length: bays }, (_, i) =>
    print(
      'BOX  ' + String(i + 1).padStart(2, '0') + '     /     ' + venue,
      ['#b01226', '#194588', '#101f29'][i % 3],
    ),
  )
  for (let i = 0; i < bays; i++) {
    const d = pitStart + i * 12
    block(d, 16.9, 4.27, 1, 0.29, 12, 0x445464)
    block(d, 16.58, 7.88, 1.35, 0.2, 12, white)
    block(d, 16.5, 5.07, 0.062, 0.074, 12, steel)
    block(d, 17, 8.94, 0.07, 0.07, 12, steel)
    for (let j = -6; j < 6; j += 2) {
      block(d + j, 16.5, 4.67, 0.055, 0.83, 0.06, steel)
      block(d + j, 17.05, 6.42, 0.19, 2.2, 0.11, steel)
      block(d + j, 17, 8.48, 0.06, 1, 0.06, steel)
    }
    for (let j = 0; j < 6; j++)
      block(d, 17.06, 0.61 + 0.47 * j, 0.05, 0.06, 11.8, 0x919ba4)
    billboard(d, 16.32, 3.84, 10.8, 1.04, -Math.PI / 2, garage[i])
    block(d - 5.86, 17.02, 1.8, 0.33, 3.8, 0.44, 0xcc1724)
    if (i % 2 === 0) flag(i / 2, d, 17.1, 10.74)
  }
  for (const distance of [150, 100, 50]) {
    const panel = print(String(distance), '#ffffff', 256)
    for (const turn of braking) {
      const d = turn - distance,
        s = -Math.sign(bend(turn))
      billboard(d, 10.5 * s, 1.5, 2.64, 1, 0, panel)
      block(d, 10.5 * s, 0.67, 0.12, 1.4, 0.12, steel)
    }
  }
  const plane = new T.PlaneGeometry()
  for (const [mat, items] of posters) {
    const mesh = new T.InstancedMesh(plane, mat, items.length)
    items.forEach((m, i) => mesh.setMatrixAt(i, m))
    scene.add(mesh)
  }
  return (t: number, camera: T.Vector3) => {
    sectors.forEach(
      ({ mesh, limit }) =>
        (mesh.visible =
          mesh.boundingSphere!.center.distanceToSquared(camera) <
          limit * limit),
    )
    waves.forEach(({ mesh, phase }) => {
      mesh.position.y = 0.061 * Math.sin(5.3 * t + phase)
      mesh.position.x = 0.038 * Math.cos(4.5 * t + phase)
    })
    flags.forEach((flag, j) => {
      const a = flag.attributes.position
      for (let k = 0; k < a.count; k++) {
        const x = a.getX(k)
        a.setZ(
          k,
          x *
            (0.131 * Math.sin(x * 3.7 - t * 6 + j) +
              0.046 * Math.sin(x * 7 - t * 9)),
        )
        a.setY(
          k,
          (k < 13 ? 1 : k < 26 ? 0 : -1) * 0.755 +
            x * 0.043 * Math.sin(t * 5 + x * 2 + j),
        )
      }
      a.needsUpdate = true
    })
  }
}
