import assert from 'node:assert/strict'
import {
  grid,
  defaults,
  dt,
  tick,
  assistedBrake,
  order,
  difficultyIds,
} from './race.ts'
import { L } from './track.ts'
import {
  arrange,
  award,
  qualify,
  rolling,
  splitTimer,
  validRun,
  ghostAt,
  finishField,
  nextStage,
} from './modes.ts'

const gas = { gas: 1, brake: 0, steer: 0, shift: 0 }
const cfg = { ...defaults, braking: true, laps: 1, slot: 0 }
assert.equal(nextStage('qualifying'), 'sprint')
assert.equal(nextStage('sprint'), 'grandprix')
assert.equal(nextStage('grandprix'), 'qualifying')
const me = rolling(grid(cfg)[0])
const timer = splitTimer(1)
for (let i = 1; i < dt ** -1 * 300 && !me.done; i++) {
  const input = { ...gas }
  assistedBrake(me, cfg, input)
  tick([me], i * dt, cfg, input)
  timer.measure(me, i * dt)
}
assert(me.done > 0)
const { run } = timer
assert(validRun(run))
assert(Math.abs(run.sectors.reduce((a, b) => a + b) - run.time) < 0.001)
assert(Math.abs(ghostAt(run, run.time, L).delta) < 0.001)
assert.equal(ghostAt(run, 0, 0).d, 0)
console.log('Assisted', run.time.toFixed(2), 'excursions', me.excursions)
const rivals = qualify(cfg, 42)
assert.equal(rivals.length, 21)
assert(rivals.every((r) => Number.isFinite(r.done) && r.done > 0))
const ids = [...rivals, me].sort((a, b) => a.done - b.done).map((r) => r.p.id)
for (const sprint of [true, false]) {
  const f = arrange(grid(cfg), ids)
  assert.deepEqual(
    order(f).map((r) => r.p.id),
    ids,
  )
  assert.equal(f.find((r) => r.controller === 'local').p.id, me.p.id)
  for (const r of f) r.controller = 'ai'
  const ranked = finishField(f, cfg, 0)
  assert(ranked.every((r) => r.done > 0))
  const points = award(ranked, sprint)
  assert.equal(points[ranked[0].p.id], sprint ? 12 : 25)
  assert.equal(
    points.reduce((a, b) => a + b),
    sprint ? 49 : 140,
  )
}
for (const [venue, weather] of [
  [21, 1],
  [21, 3],
  [8, 1],
  [11, 1],
]) {
  let previous = Infinity
  for (const difficulty of difficultyIds) {
    const prefs = { ...cfg, difficulty, venue, weather }
    const field = grid(prefs, 31)
    for (const r of field) r.controller = 'ai'
    const finish = finishField(field, prefs, 0)
    assert(finish.every((r) => r.done > 0))
    const avg = field.reduce((n, r) => n + r.done, 0) / 22
    console.log(
      venue,
      weather,
      difficulty,
      avg.toFixed(1),
      finish[0].done.toFixed(1),
      field.reduce((n, r) => n + r.excursions, 0),
    )
    if (difficulty !== 3) {
      assert(avg < previous)
      previous = avg
    }
  }
}
