import * as T from 'three'
import { makers, type RiderProfile } from './race'
const rgb = (n: number) => '#' + n.toString(16).padStart(6, '0')
function sheet(
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
const weave = sheet(32, 32, (c) => {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      c.fillStyle = (x + y) % 4 < 2 ? '#292b2e' : '#17191d'
      c.fillRect(4 * x, 4 * y, 4, 4)
      c.fillStyle = '#ffffff0f'
      c.fillRect(4 * x, 4 * y, 1, 4)
    }
})
weave.wrapS = weave.wrapT = T.RepeatWrapping
const sidewall = sheet(512, 512, (c) => {
  c.translate(256, 256)
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI)
    c.fillStyle = '#ffe437'
    c.fillRect(-18, -216, 36, 19)
    c.fillStyle = '#184493'
    c.fillRect(-17, -213, 34, 13)
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    c.font = 'italic bold 16px Arial'
    for (let j = 0; j < 8; j++) {
      c.save()
      c.rotate((j - 3.5) * 0.064)
      c.fillText('MICHELIN'[j], 0, -200)
      c.restore()
    }
  }
})
// Build one paint atlas per motorcycle, with separate projections for each flank.
const maps = new Map<number, T.Texture>()
function atlas(p: RiderProfile) {
  return sheet(2048, 512, (c) => {
    const red = rgb(p.paint),
      trim = rgb(p.trim),
      stripe = rgb(p.flash)
    const brand = makers[p.brand]
    c.fillStyle = red
    c.fillRect(0, 0, 2048, 512)
    for (const s of [-1, 1]) {
      c.save()
      c.translate(s < 0 ? 512 : 1536, 512)
      c.scale(1, -1)
      function patch(color: string, ...points: number[]) {
        c.beginPath()
        for (let n = 0; n < points.length; n += 2)
          c.lineTo(s * points[n] * 465, points[n + 1] * 420)
        c.fillStyle = color
        c.closePath()
        c.fill()
      }
      function print(
        text: string,
        forward: number,
        height: number,
        size: number,
        width: number,
        color: string,
        angle = 0.0,
      ) {
        c.save()
        c.translate(s * forward * 465, height * 420)
        c.scale(1, -1)
        c.rotate(-s * angle)
        c.font = 'italic 1000 ' + size + 'px Arial'
        c.fillStyle = color
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.lineWidth = 1.6
        c.strokeStyle = '#111324'
        c.strokeText(text, 0, 0, width)
        c.fillText(text, 0, 0, width)
        c.restore()
      }
      const n = p.brand
      patch(
        trim,
        -0.31,
        0.1,
        -0.28,
        0.34,
        0.4,
        0.59,
        0.63,
        0.88,
        0.71,
        0.83,
        0.3,
        0.22,
      )
      patch(stripe, -0.28, 0.24, -0.26, 0.37, 0.45, 0.586, 0.32, 0.49)
      patch(red, -0.28, 0.46, 0.39, 0.572, 0.48, 0.88, 0.12, 0.87)
      patch(stripe, 0.28, 0.8, 0.67, 0.95, 1.04, 0.94, 0.71, 0.91)
      patch(
        trim,
        -0.97,
        0.78,
        -0.87,
        0.96,
        -0.54,
        0.85,
        -0.37,
        0.84,
        -0.43,
        0.74,
      )
      patch(stripe, -0.95, 0.88, -0.94, 0.927, -0.465, 0.826, -0.645, 0.838)
      if (n === 1 || n === 2 || n === 3)
        patch(stripe, 0.048, 0.43, 0.28, 0.76, 0.53, 0.9, 0.31, 0.565)
      if (n === 4)
        patch('#ffffff', 0.01, 0.31, 0.05, 0.535, 0.474, 0.795, 0.5, 0.602)
      if (p.team.startsWith('Trackhouse')) {
        for (let j = 0; j < 5; j++)
          patch(
            j % 2 ? '#fff' : trim,
            -0.2,
            0.23 + 0.03 * j,
            0.125,
            0.32 + 0.03 * j,
            0.125,
            0.35 + 0.03 * j,
            -0.2,
            0.26 + 0.03 * j,
          )
      }
      print(brand.name.toUpperCase(), 0.116, 0.277, 20, 127, '#fff', 0.17)
      print(p.sponsor, 0.243, 0.53, 34, 155, n === 4 ? '#098448' : '#fff', 0.24)
      print(p.number, 0.515, 0.831, 43, 65, '#fff', 0.19)
      print(brand.name.toUpperCase(), 0.075, 0.926, 13, 72, '#fff', 0.105)
      print(p.sponsor, -0.641, 0.901, 13, 87, '#fff', -0.21)
      print('MOTO   NEON', 0.188, 0.455, 9, 65, '#ffffff', 0.22)
      c.restore()
    }
  })
}
export function finishPaint(m: T.Group, p: RiderProfile, hi: boolean) {
  const map = maps.get(p.id) ?? atlas(p)
  maps.set(p.id, map)
  const paint = new T.MeshPhysicalMaterial({
    map,
    metalness: 0.2,
    roughness: 0.27,
    clearcoat: 0.73,
    clearcoatRoughness: 0.16,
  })
  const carbon = new T.MeshStandardMaterial({
    map: weave,
    metalness: 0.48,
    roughness: 0.34,
  })
  m.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.parent?.name !== 'Frame') return
    const name = o.material.name
    if (name !== 'Paint' && !(name === 'Carbon' && hi)) return
    const a = o.geometry.attributes.position,
      uv = []
    for (let j = 0; j < a.count; j++) {
      const x = a.getX(j),
        y = a.getY(j),
        z = a.getZ(j)
      if (name === 'Carbon') uv.push((z + x) * 6, y * 6)
      else
        uv.push(
          (x < 0 ? 512 + 465 * z : 1536 - 465 * z) / 2048,
          (y * 420) / 512,
        )
    }
    o.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    o.material = name === 'Paint' ? paint : carbon
  })
  const panels = [
    [0, 0.16, 0.844, 0.77, 0.944],
    [0.006, 0.105, 0.795, 0.682, 0.934],
    [-0.018, 0.132, 0.88, 0.746, 0.939],
    [0.018, 0.151, 0.805, 0.696, 0.93],
    [0, 0.105, 0.79, 0.702, 0.905],
  ][p.brand]
  const [offset, width, top, bottom, tip] = panels
  for (const s of [-1, 1]) {
    const guard = new T.Mesh(
      new T.BoxGeometry(width, 0.018, 0.232),
      new T.MeshStandardMaterial({
        color: p.trim,
        roughness: 0.26,
        metalness: 0.6,
      }),
    )
    guard.position.set(s * (0.226 + offset), bottom, -(tip - 0.208))
    guard.rotation.set(-0.15, s * (0.25 - p.brand * 0.11), s * 0.09)
    const cap = new T.Mesh(
      new T.BoxGeometry(0.012, top - bottom, 0.138),
      new T.MeshStandardMaterial({ color: p.flash }),
    )
    cap.position.set(
      s * (0.226 + offset + width / 2),
      0.5 * (bottom + top),
      -(tip - 0.212),
    )
    cap.rotation.x = 0.27
    m.getObjectByName('Frame')!.add(guard, cap)
    if (hi) {
      for (const [name, x] of [
        ['Front', 0.068],
        ['Rear', 0.103],
      ] as const) {
        const stamp = new T.Mesh(
          new T.PlaneGeometry(0.64, 0.64),
          new T.MeshBasicMaterial({
            map: sidewall,
            transparent: true,
            depthWrite: false,
          }),
        )
        stamp.rotation.y = (s * Math.PI) / 2
        stamp.position.x = s * x
        m.getObjectByName(name)!.add(stamp)
      }
    }
  }
}
