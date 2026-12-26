import * as T from 'three'
import { makers, type RiderProfile } from './race'

const css = (n: number) => '#' + n.toString(16).padStart(6, '0')
function design(width: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = width
  draw(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const leather = design(128, (c) => {
  c.fillStyle = '#eee'
  c.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 128; i += 8)
    for (let j = 0; j < 128; j += 8) {
      c.fillStyle = '#999'
      c.beginPath()
      c.arc(i + 4, j + 4, 1.3, 0, Math.PI * 2)
      c.fill()
    }
})
leather.wrapS = leather.wrapT = T.RepeatWrapping
const skins = new Map<number, T.Texture>()
function shell(p: RiderProfile) {
  if (!skins.has(p.id))
    skins.set(
      p.id,
      design(512, (c) => {
        c.fillStyle = css(p.paint)
        c.fillRect(0, 0, 512, 512)
        for (const side of [-1, 1]) {
          c.save()
          c.translate(256, 0)
          c.scale(side, 1)
          for (const [color, x] of [
            [0x101222, 10],
            [p.flash, 28],
            [p.trim, 48],
            [p.paint, 79],
          ]) {
            c.fillStyle = css(color)
            c.beginPath()
            c.moveTo(x, 0)
            c.lineTo(x * 1.6, 155)
            c.lineTo(225, 71)
            c.lineTo(190, 166)
            c.lineTo(x, 285)
            c.lineTo(245, 198)
            c.lineTo(235, 303)
            c.lineTo(x * 1.6, 410)
            c.lineTo(236, 459)
            c.lineTo(226, 512)
            c.lineTo(x, 512)
            c.closePath()
            c.fill()
          }
          c.restore()
        }
        const accent = [
          '#ffdc2f',
          '#59f6ec',
          '#ff603b',
          '#ffffff',
          '#b5ff36',
          '#478cff',
        ][p.id % 6]
        for (const s of [-1, 1]) {
          c.save()
          c.translate(256, 0)
          c.scale(s, 1)
          c.fillStyle = accent
          c.beginPath()
          const stagger = 22 * (p.id % 4)
          c.moveTo(20, 25 + stagger)
          c.lineTo(156, 51 + stagger)
          c.lineTo(234, 200 - stagger * 0.5)
          c.lineTo(124, 76 + stagger)
          c.lineTo(42, 72 + stagger)
          c.fill()
          for (let j = 0; j < 4; j++)
            c.fillRect(116 + j * 14, 305 - j * 11, 9, 23)
          c.restore()
        }
        c.fillStyle = '#111526'
        c.fillRect(0, 331, 512, 64)
        c.font = 'italic 1000 43px Arial'
        c.fillStyle = '#fff'
        c.textAlign = 'center'
        c.fillText(
          '#' + p.number + '  /  ' + makers[p.brand].name.toUpperCase(),
          256,
          378,
          230,
        )
      }),
    )
  return skins.get(p.id)!
}
const backs = new Map<number, T.Texture>()
function backPanel(p: RiderProfile) {
  let tex = backs.get(p.id)
  if (tex) return tex
  tex = design(512, (c) => {
    c.fillStyle = css(p.trim)
    c.fillRect(0, 0, 512, 512)
    for (const sign of [-1, 1]) {
      c.save()
      c.translate(256, 0)
      c.scale(sign, 1)
      c.fillStyle = css(p.paint)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(220, 0)
      c.lineTo(67, 512)
      c.lineTo(0, 512)
      c.fill()
      c.strokeStyle = css(p.flash)
      c.lineWidth = 18
      c.beginPath()
      c.moveTo(221, 28)
      c.lineTo(181, 292)
      c.lineTo(87, 443)
      c.stroke()
      c.setLineDash([6, 4])
      c.lineWidth = 3
      c.strokeStyle = '#171825'
      c.stroke()
      c.restore()
    }
    c.fillStyle = '#0c101b'
    c.fillRect(0, 87, 512, 74)
    c.fillStyle = 'white'
    c.font = 'italic 1000 65px Arial'
    c.textAlign = 'center'
    c.fillText(makers[p.brand].name.toUpperCase(), 256, 146, 295)
    c.font = 'italic 1000 244px Arial'
    c.lineJoin = 'round'
    c.lineWidth = 25
    c.strokeStyle = '#090c14'
    c.strokeText(p.number, 256, 355, 304)
    c.fillStyle = '#fff'
    c.fillText(p.number, 256, 355, 304)
    c.fillStyle = '#101523'
    c.fillRect(79, 377, 354, 65)
    c.fillStyle = '#fff'
    c.font = 'italic bold 48px Arial'
    c.fillText(p.sponsor.toUpperCase(), 256, 425, 252)
    for (let i = 0; i < 512; i += 7)
      for (let j = 0; j < 512; j += 7) {
        c.fillStyle = '#0002'
        c.fillRect(i, j, 2, 2)
      }
  })
  backs.set(p.id, tex)
  return tex
}

// Graphics projected along the bone so the lettering follows the surface
// of the leathers as the rider changes posture.
const badges = new Map<number, T.Texture>()
function teamPatch(mesh: T.Mesh, part: string, profile: RiderProfile) {
  const upper = part.startsWith('Upper'),
    side = part.endsWith('-1') ? -1 : 1
  const key = 2 * profile.id + Number(upper)
  let map = badges.get(key)
  if (!map) {
    map = design(256, (c) => {
      c.fillStyle = css(profile.paint)
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = css(profile.trim)
      c.beginPath()
      c.moveTo(0, 179)
      c.lineTo(256, 126)
      c.lineTo(256, 256)
      c.lineTo(0, 256)
      c.fill()
      c.fillStyle = '#111723'
      c.fillRect(23, 76, 210, 100)
      c.strokeStyle = css(profile.flash)
      c.lineWidth = 4
      c.strokeRect(23, 76, 210, 100)
      c.textAlign = 'center'
      c.font = 'italic 1000 52px Arial'
      c.fillStyle = '#fff'
      c.fillText(
        upper ? makers[profile.brand].name.toUpperCase() : profile.sponsor,
        128,
        145,
        185,
      )
      c.fillStyle = css(profile.flash)
      c.fillRect(68, 192, 120, 6)
      for (let y = 0; y < 256; y += 6)
        for (let x = 0; x < 256; x += 6) {
          c.fillStyle = '#0002'
          c.fillRect(x, y, 2, 2)
        }
    })
    badges.set(key, map)
  }
  const geo = mesh.geometry
  if (!geo.attributes.uv) {
    const a = geo.attributes.position,
      uv = []
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i),
        z = a.getZ(i)
      const u = upper ? (z - 0.029) * 5.3 : (-z - 0.148) * 3.95
      const v = upper ? (y + 0.058) * 8.2 : (y - 0.64 * z) * 6
      uv.push(0.5 + (upper ? -side : side) * u, 0.5 + v)
    }
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  }
  mesh.material = new T.MeshStandardMaterial({
    map,
    roughness: 0.48,
    bumpMap: leather,
    bumpScale: 0.001,
  })
}
export function equipment(m: T.Group, p: RiderProfile) {
  const helmet = new T.MeshPhysicalMaterial({
    map: shell(p),
    metalness: 0.22,
    roughness: 0.2,
    clearcoat: 1,
  })
  const suit = new Map<string, T.MeshStandardMaterial>()
  m.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.parent) return
    const part = o.parent.name,
      name = o.material.name
    if (!/^(Helmet|Rider|Upper|Sleeve|Glove|Shin|Boot|Leg)/.test(part)) return
    if (part === 'Rider' && name === 'Trim') {
      const geo = o.geometry as T.BufferGeometry
      if (!geo.attributes.uv) {
        const a = geo.attributes.position,
          uv = []
        for (let j = 0; j < a.count; j++)
          uv.push(0.5 + a.getX(j) * 3.95, 0.09 - a.getZ(j) * 2.09)
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      }
      o.material = new T.MeshStandardMaterial({
        map: backPanel(p),
        roughness: 0.43,
        bumpMap: leather,
        bumpScale: 0.00085,
      })
      return
    }
    if (part === 'Helmet' && name === 'Visor') {
      o.material = new T.MeshPhysicalMaterial({
        color: [0x283656, 0x6a3641, 0x183a40, 0x513f29][p.id % 4],
        roughness: 0.105,
        metalness: 0.69,
        clearcoat: 1,
        iridescence: 0.72,
      })
      return
    }
    if (name === 'Paint' && /^(Upper|Leg)/.test(part)) {
      teamPatch(o, part, p)
      return
    }
    const isShell = part === 'Helmet' && name === 'Paint'
    if (!isShell && !['Paint', 'Leather'].includes(name)) return
    // Store UVs once per shared GLB geometry. Helmet artwork wraps over the crown.
    const geo = o.geometry as T.BufferGeometry
    if (!geo.attributes.uv) {
      const a = geo.attributes.position,
        uv = []
      for (let j = 0; j < a.count; j++) {
        const x = a.getX(j),
          y = a.getY(j),
          z = a.getZ(j)
        if (isShell) uv.push(0.5 + x * 2.88, 0.5 + (y - z * 0.66) * 1.95)
        else uv.push((x + z * 0.66) * 7, (y - z * 0.5) * 7)
      }
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
    if (isShell) {
      o.material = helmet
      return
    }
    if (!suit.has(name))
      suit.set(
        name,
        new T.MeshStandardMaterial({
          color: name === 'Paint' ? p.paint : 0x282731,
          roughness: 0.56,
          metalness: 0.03,
          map: leather,
          bumpMap: leather,
          bumpScale: 0.0014,
        }),
      )
    o.material = suit.get(name)
  })
}

// Solve the elbow/knee on the intersection of two spheres. Each limb
// rotates about its own pivot while wrists and boots stay on the controls.
function chain(
  root: T.Group,
  upperName: string,
  lowerName: string,
  endName: string,
) {
  const upper = root.getObjectByName(upperName)!,
    lower = root.getObjectByName(lowerName)!,
    end = root.getObjectByName(endName)!
  const a = lower.position.clone().sub(upper.position),
    b = end.position.clone().sub(lower.position)
  const l = a.length(),
    r = b.length()
  a.normalize()
  b.normalize()
  const delta = new T.Vector3(),
    pole = new T.Vector3(),
    tmp = new T.Vector3()
  return (start: T.Vector3, x: number, y: number, z: number) => {
    const d = delta.subVectors(end.position, start).length()
    delta.normalize()
    const along = T.MathUtils.clamp((l * l - r * r + d * d) / (2 * d), 0, l)
    pole.set(x, y, z)
    pole.addScaledVector(delta, -pole.dot(delta)).normalize()
    upper.position.copy(start)
    lower.position
      .copy(start)
      .addScaledVector(delta, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, l * l - along * along)))
    upper.quaternion.setFromUnitVectors(
      a,
      tmp.subVectors(lower.position, start).normalize(),
    )
    lower.quaternion.setFromUnitVectors(
      b,
      tmp.subVectors(end.position, lower.position).normalize(),
    )
  }
}
export function rig(root: T.Group) {
  const body = root.getObjectByName('Rider')!,
    helmet = root.getObjectByName('Helmet')!
  const limbs = [-1, 1].map((s) => ({
    s,
    arm: chain(root, 'Upper' + s, 'Sleeve' + s, 'Glove' + s),
    leg: chain(root, 'Leg' + s, 'Shin' + s, 'Boot' + s),
  }))
  const v = new T.Vector3()
  return (lean: number, load: number, speed: number, travel: number) => {
    const braking = Math.max(0, load),
      sit = 1 - T.MathUtils.smoothstep(speed, 4, 36)
    const rise = 0.235 * sit + 0.315 * braking
    body.position.set(
      0.094 * lean,
      0.874 + 0.012 * braking,
      0.335 + 0.019 * braking,
    )
    body.rotation.set(rise, lean * 0.068, -lean * 0.17, 'ZXY')
    body.updateMatrix()
    helmet.position
      .set(0.078 * lean, 0.424 + 0.016 * sit, -0.613)
      .applyMatrix4(body.matrix)
    helmet.rotation.set(-rise * 0.76, -lean * 0.5, lean * 0.58)
    helmet.position.y +=
      Math.sin(travel * 0.52) * Math.min(0.004, speed * 0.00009)
    for (const { s, arm, leg } of limbs) {
      const inside = Math.max(0, s * lean)
      arm(
        v.set(0.19 * s, 0.26, -0.438).applyMatrix4(body.matrix),
        s * (0.48 + inside * 0.36),
        -0.6,
        1,
      )
      leg(
        v.set(0.131 * s + 0.063 * lean, 0.867, 0.313),
        s * (0.57 + inside * 2.1),
        -0.19,
        -1,
      )
    }
  }
}
