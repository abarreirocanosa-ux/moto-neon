import * as T from 'three'
import { circuits } from './circuits.ts'
export { circuits }
export const homeTrack = circuits.length - 1
export let active = circuits[homeTrack]
export let L = active.length
let samples: T.Vector3[]
const idx = (n: number) => ((n % L) + L) % L

export function loadLayout(id: number) {
  active = circuits[id] ?? circuits[homeTrack]
  L = active.length
  const line = new T.CatmullRomCurve3(
    active.points.map(([x, z]) => new T.Vector3(x, 0, z)),
    true,
  )
  line.arcLengthDivisions = 16000
  const centre = new T.Box3()
    .setFromPoints(line.points)
    .getCenter(new T.Vector3())
  const scale = L / line.getLength()
  samples = Array.from({ length: L }, (_, i) =>
    line
      .getPointAt(i / L)
      .sub(centre)
      .multiplyScalar(scale),
  )
}
loadLayout(homeTrack)

// Limit scenery to the nearest strip of track, especially inside hairpins.
// Solve |p + offset * normal - q| = offset for each nearby sample q.
export function verges() {
  const edges = Array.from({ length: L }, (_, i) => {
    const p = samples[i],
      a = yaw(i),
      nx = Math.cos(a),
      nz = -Math.sin(a)
    const widths = [52, 52]
    for (let j = 0; j < L; j += 5) {
      const dx = samples[j].x - p.x,
        dz = samples[j].z - p.z
      const sq = dx * dx + dz * dz
      if (sq > 10816 || sq < 36) continue
      const dot = dx * nx + dz * nz
      const s = Number(dot > 0)
      widths[s] = Math.min(widths[s], sq / (2 * Math.abs(dot)))
    }
    return widths
  })
  return (d: number, side: number) =>
    edges[idx(Math.round(d))][Number(side > 0)]
}
export type Verge = ReturnType<typeof verges>

export function pos(d: number, x = 0, y = 0) {
  const i = Math.floor(d),
    p = samples[idx(i)].clone().lerp(samples[idx(i + 1)], d - i)
  const a = yaw(d)
  return p.set(p.x + x * Math.cos(a), y + elevation(d), p.z - x * Math.sin(a))
}
export function yaw(d: number) {
  const i = Math.floor(d),
    a = samples[idx(i - 4)],
    b = samples[idx(i + 4)]
  return Math.atan2(a.x - b.x, a.z - b.z)
}
export function bend(d: number) {
  return Math.sin(yaw(d - 9) - yaw(d + 9)) / 18
}

export function elevation(d: number) {
  const a = (d * 2 * Math.PI) / L
  return active.relief * (3.2 * Math.sin(a) ** 3 + 1.6 * Math.sin(a * 3) ** 3)
}
