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
        c.fillStyle = '#111526'
        c.fillRect(0, 331, 512, 64)
        c.font = 'italic 1000 43px Arial'
        c.fillStyle = '#fff'
        c.textAlign = 'center'
        c.fillText('NEON', 256, 378)
      }),
    )
  return skins.get(p.id)!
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
  const logo = design(256, (c) => {
    c.fillStyle = '#12131d'
    c.fillRect(0, 56, 256, 144)
    c.font = 'italic 900 61px Arial'
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.fillText(makers[p.brand].name.toUpperCase(), 128, 147, 245)
  })
  const patch = new T.Mesh(
    new T.PlaneGeometry(0.225, 0.108),
    new T.MeshBasicMaterial({
      map: logo,
      transparent: true,
      depthWrite: false,
    }),
  )
  patch.position.set(0, 0.122, 0.069)
  patch.rotation.x = -0.48
  m.getObjectByName('Rider')!.add(patch)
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
    const rise = 0.16 * sit + 0.27 * braking
    body.position.set(
      0.079 * lean,
      0.874 + 0.012 * braking,
      0.335 + 0.019 * braking,
    )
    body.rotation.set(rise, lean * 0.068, -lean * 0.17, 'ZXY')
    body.updateMatrix()
    helmet.position
      .set(0.062 * lean, 0.39 + 0.022 * sit, -0.625)
      .applyMatrix4(body.matrix)
    helmet.rotation.set(-rise * 0.32, -lean * 0.44, lean * 0.57)
    helmet.position.y +=
      Math.sin(travel * 0.52) * Math.min(0.004, speed * 0.00009)
    for (const { s, arm, leg } of limbs) {
      const inside = Math.max(0, s * lean)
      arm(
        v.set(0.19 * s, 0.26, -0.438).applyMatrix4(body.matrix),
        s * (0.55 + inside * 0.33),
        -1,
        0.69,
      )
      leg(
        v.set(0.131 * s + 0.063 * lean, 0.867, 0.313),
        s * (0.31 + inside * 2.1),
        -0.19,
        -1,
      )
    }
  }
}
