import assert from 'node:assert/strict'
import { profiles, grid, tick, dt, defaults, limit, order } from './race.ts'
import { pos, L, bend } from './track.ts'
assert.equal(new Set(profiles.map((p) => p.name)).size, 22)
assert.equal(new Set(profiles.map((p) => p.number)).size, 22)
assert.equal(new Set(profiles.map((p) => p.team)).size, 11)
assert.equal(new Set(profiles.map((p) => p.brand)).size, 5)
assert.equal(new Set(profiles.map((p) => p.team + ':' + p.sponsor)).size, 12)
for (const person of profiles) {
  const field = grid({ ...defaults, person: person.id })
  assert.equal(field[defaults.slot].p.number, person.number)
}
assert(pos(0).distanceTo(pos(L)) < 0.001)
let length = 0
for (let d = 0; d < L; d++) length += pos(d).distanceTo(pos(d + 1))
assert(Math.abs(length - L) < 1)
const gas = { gas: 1, brake: 0, steer: 0, shift: 0 }
const recovery = grid(defaults)[11]
recovery.x = 10
for (let i = 0; i < 420; i++) tick([recovery], 1, defaults, gas)
assert.equal(recovery.v, 0)
assert(recovery.blocked)
for (let i = 0; i < 420; i++)
  tick([recovery], 1, defaults, { ...gas, steer: -1 })
assert(recovery.x < 7 && recovery.v > 0)
for (const [laps, weather, slot, difficulty] of [
  [1, 0, 0, 0],
  [3, 1, 11, 1],
  [1, 2, 21, 2],
  [5, 3, 7, 3],
]) {
  const cfg = {
    ...defaults,
    laps,
    weather,
    slot,
    difficulty,
    person: 21 - slot,
  }
  const f = grid(cfg),
    r = f[slot]
  assert.equal(new Set(f.map((x) => x.p.id)).size, 22)
  assert.equal(r.controller, 'local')
  let t = 0,
    peak = 0,
    lean = 0
  while (t < laps * 240 && f.some((x) => !x.done)) {
    const brake = Number(r.v > limit(r.d + 4, weather === 3))
    const steer = Math.max(
      -1,
      Math.min(1, (bend(r.d + 3) * r.v * r.v * 0.19 - r.x * 1.35) / 7.8),
    )
    tick(f, t, cfg, { gas: 1 - brake, brake, steer, shift: 0 })
    peak = Math.max(peak, r.v)
    lean = Math.max(lean, Math.abs(r.lean))
    t += dt
  }
  console.log({
    laps,
    weather,
    peak: Math.round(peak * 3.6),
    lean: Math.round((lean * 180) / Math.PI),
    seconds: Math.round(t),
    finished: f.filter((x) => x.done).length,
  })
  assert(f.every((x) => x.d === L * laps && x.done > 0))
  assert(order(f)[0].done < order(f)[21].done)
  assert(lean > 0.58 && peak > 55)
}

// Both bikes react and contact severity depends on the closing speed.
const neutral = { ...gas, gas: 0 }
function pair(x, d, v, dx) {
  const [a, b] = grid(defaults)
  for (const r of [a, b])
    Object.assign(r, {
      controller: 'local',
      d: 20,
      x: 0,
      delay: 0,
      v: 30,
      gear: 2,
    })
  Object.assign(b, { x, d: 20 + d, v, dx })
  tick([a, b], 1, defaults, neutral)
  return [a, b]
}
const [slow, light] = pair(0, -1.92, 31, 0)
const [front, rear] = pair(0, -1.92, 50, 0)
assert(rear.impact > light.impact && front.impact > slow.impact)
assert(front.v < 30 && rear.v < front.v && rear.collisions === 1)
assert(front.dx * rear.dx < 0 && front.d - rear.d >= 1.99)
const [left, right] = pair(0.79, 0, 30, -5)
assert(left.dx < 0 && right.dx > 0 && left.v < 30 && right.v < 30)
for (let i = 0; i < 42; i++)
  tick([left, right], 1 + dt * (i + 1), defaults, neutral)
assert.equal(left.collisions, 1)
assert.equal(pair(1.05, 0, 30, 0)[0].collisions, 0)
assert.equal(pair(0, L - 1.94, 40, 0)[0].collisions, 1)
const [stalled] = grid(defaults)
Object.assign(stalled, { x: 9.6, off: true, delay: 0 })
for (let i = 0; i < 480; i++) tick([stalled], i * dt, defaults, neutral)
assert(stalled.v > 0 && !stalled.off)
function benchmark(difficulty, seed = 1, weather = 1) {
  const cfg = { ...defaults, laps: 1, difficulty, weather }
  const racers = grid(cfg, seed)
  for (const r of racers) r.controller = 'ai'
  let t = 0
  while (t < 205 && racers.some((r) => !r.done)) {
    tick(racers, t, cfg, neutral)
    t += dt
  }
  assert(racers.every((r) => r.done > 0))
  const total = (key) => racers.reduce((sum, r) => sum + r[key], 0)
  return {
    time: Math.round(total('done') / 22),
    hits: total('collisions') / 2,
    off: total('excursions'),
    passes: total('passes'),
  }
}
const dry = [0, 1, 4, 2, 5].map((i) => benchmark(i))
console.table(dry)
for (let i = 1; i < dry.length; i++) assert(dry[i].time < dry[i - 1].time)
assert.deepEqual(benchmark(1), dry[1])
assert(
  dry.some((b) => b.hits > 0) &&
    dry.some((b) => b.off > 0) &&
    dry.every((b) => b.passes > 0),
)
const rainy = benchmark(1, 1, 3)
console.log('Wet:', rainy)
assert(rainy.time > dry[1].time)
