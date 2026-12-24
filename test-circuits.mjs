import assert from 'node:assert/strict'
import { circuits, L, pos, bend, active } from './track.ts'
import { grid, tick, dt, defaults, limit } from './race.ts'
assert.equal(circuits.length, 22)
assert.equal(new Set(circuits.map((c) => c.source)).size, 22)
for (const [venue, c] of circuits.entries()) {
  const cfg = { ...defaults, venue, laps: 1, weather: venue % 4 }
  const field = grid(cfg, 42)
  assert.equal(active, c)
  assert.equal(L, c.length)
  assert(pos(0).distanceTo(pos(L)) < 1e-6)
  let length = 0,
    curvature = 0
  for (let d = 0; d < L; d++) {
    length += pos(d).distanceTo(pos(d + 1))
    curvature = Math.max(curvature, Math.abs(bend(d)))
    assert(Number.isFinite(limit(d)) && Number.isFinite(limit(d, true)))
  }
  assert(Math.abs(length - L) < 3)
  for (const r of field) r.controller = 'ai'
  let t = 0
  while (t < 320 && field.some((r) => !r.done)) {
    tick(field, t, cfg, { gas: 0, brake: 0, steer: 0, shift: 0 })
    t += dt
  }
  console.log(
    c.title,
    L,
    Math.round(1 / curvature),
    Math.round(t),
    field.filter((r) => r.done).length,
  )
  assert(
    field.every((r) => r.d === L && r.done > 0),
    c.name,
  )
}
