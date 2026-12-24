import { grid, tick, dt, order, type Config, type Racer } from './race.ts'
import { L } from './track.ts'
export const stages = {
  quick: 'Carrera rápida',
  time: 'Contrarreloj',
  qualifying: 'Clasificación',
  sprint: 'Sprint',
  grandprix: 'Gran Premio',
}
export type Stage = keyof typeof stages
export const isSolo = (stage: Stage) =>
  stage === 'time' || stage === 'qualifying'
export const nextStage = (stage: Stage): Stage =>
  stage === 'qualifying'
    ? 'sprint'
    : stage === 'sprint'
      ? 'grandprix'
      : stage === 'grandprix'
        ? 'qualifying'
        : stage

// Set up a rolling start for timed laps, outside the measured section.
export function rolling(r: Racer) {
  Object.assign(r, {
    d: -65,
    x: 0,
    v: 32,
    gear: 2,
    delay: 0,
    dx: 0,
    target: 0,
    throttle: 0.75,
  })
  return r
}
const none = { gas: 0, brake: 0, steer: 0, shift: 0 }
export function qualify(cfg: Config, seed: number) {
  const one = { ...cfg, laps: 1 }
  const rivals = grid(one, seed).filter((r) => r.p.id !== cfg.person)
  for (const r of rivals) {
    rolling(r)
    const single = [r]
    let start = 0
    for (let i = 1; i <= 360 / dt && !r.done; i++) {
      const before = r.d
      tick(single, i * dt, one, none)
      if (before < 0 && r.d >= 0) start = i * dt - r.d / Math.max(0.01, r.v)
    }
    r.done = r.done ? r.done - start : Infinity
  }
  return rivals
}
export function arrange(field: Racer[], ids: number[]) {
  const ordered = ids.map((id) => field.find((r) => r.p.id === id)!)
  ordered.forEach((r, i) => {
    r.d = -7 - i * 3
    r.x = r.target = ((i % 3) - 1) * 3
  })
  return ordered
}
export function finishField(field: Racer[], cfg: Config, time: number) {
  const end = time + cfg.laps * 360
  while (time < end && field.some((r) => !r.done)) {
    time += dt
    tick(field, time, cfg, none)
  }
  return order(field)
}
export function award(results: Racer[], sprint: boolean) {
  const scale = sprint
    ? [12, 9, 7, 6, 5, 4, 3, 2, 1]
    : [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
  const points = Array(22).fill(0) as number[]
  results.forEach((r, i) => (points[r.p.id] = r.done ? (scale[i] ?? 0) : 0))
  return points
}

// Sample time and lateral offset at equal distance intervals. A fixed number
// of samples keeps local records small regardless of speed or frame rate.
const steps = 500
export type Run = { time: number; sectors: number[]; samples: number[] }
export function validRun(run: Run | null): run is Run {
  return (
    !!run &&
    Number.isFinite(run.time) &&
    run.time > 0 &&
    Array.isArray(run.sectors) &&
    run.sectors.length === 3 &&
    run.sectors.every(Number.isFinite) &&
    Array.isArray(run.samples) &&
    run.samples.length === (steps + 1) * 3 &&
    run.samples.every(Number.isFinite)
  )
}
export function splitTimer(laps: number) {
  let start = -1,
    previous = 0,
    next = 0,
    sector = 1
  const run: Run = { time: 0, sectors: [], samples: [] }
  const lengths: number[] = []
  const measure = (r: Racer, t: number) => {
    const at = r.done || t,
      d = r.d
    if (d < 0) return
    if (start < 0) start = at - d / Math.max(0.01, r.v)
    const elapsed = at - start
    if (laps === 1) {
      while (next <= steps && d >= (next * L) / steps) {
        run.samples.push(
          Math.round(
            (elapsed - (d - (next * L) / steps) / Math.max(0.01, r.v)) * 1000,
          ),
          Math.round(r.x * 100),
          Math.round(r.lean * 100),
        )
        next++
      }
      while (sector <= 3 && d >= (sector * L) / 3) {
        const split = elapsed - (d - (sector * L) / 3) / Math.max(0.01, r.v)
        run.sectors.push(split - previous)
        previous = split
        sector++
      }
    }
    if (d >= (lengths.length + 1) * L && lengths.length < laps) {
      lengths.push(
        elapsed - (d - (lengths.length + 1) * L) / Math.max(0.01, r.v),
      )
    }
    run.time = elapsed
  }
  return {
    measure,
    run,
    lengths,
    elapsed: (t: number) => (start < 0 ? 0 : Math.max(0, t - start)),
    started: () => start >= 0,
  }
}
export function ghostAt(run: Run, t: number, d: number) {
  const data = run.samples,
    ms = t * 1000
  let a = 0,
    b = steps
  while (b - a > 1) {
    const j = (a + b) >> 1
    if (data[j * 3] > ms) b = j
    else a = j
  }
  const f = Math.min(
    1,
    Math.max(0, (ms - data[3 * a]) / Math.max(1, data[3 * b] - data[3 * a])),
  )
  const interp = (offset: number) =>
    (data[a * 3 + offset] * (1 - f) + data[b * 3 + offset] * f) / 100
  const p = Math.min(steps, Math.max(0, (d * steps) / L)),
    k = Math.min(steps - 1, Math.floor(p))
  return {
    d: ((a + f) * L) / steps,
    x: interp(1),
    lean: interp(2),
    delta: t - ((1 - (p - k)) * data[k * 3] + (p - k) * data[k * 3 + 3]) / 1000,
  }
}
