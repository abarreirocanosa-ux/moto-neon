import { makers, profiles } from './season.ts'
export { makers, profiles }
import {
  L,
  elevation,
  bend,
  active,
  circuits,
  homeTrack,
  loadLayout,
} from './track.ts'
export type RiderProfile = (typeof profiles)[number]
export type BikeSpec = (typeof makers)[number]
export type ControlInput = {
  gas: number
  brake: number
  steer: number
  shift: number
}
export type Controller = 'local' | 'ai' | 'remote'
export const defaults = {
  venue: homeTrack,
  laps: 3,
  slot: 11,
  person: 0,
  weather: 1,
  difficulty: 1,
  assist: true,
  manual: false,
  adaptive: 1,
}
export type Config = typeof defaults
export const clamp = (a: number, b: number, c: number) =>
  Math.max(b, Math.min(c, a))
export const dt = 1 / 120
const gradients = () =>
  Array.from({ length: L }, (_, i) => (elevation(i + 2) - elevation(i - 2)) / 4)
let slope = gradients()
let curves = Array.from({ length: L }, (_, i) => bend(i))
const index = (d: number) => ((Math.floor(d) % L) + L) % L
function speeds(wet: boolean) {
  const m = curves.map((k) =>
    Math.min(
      wet ? 78 : 89,
      Math.sqrt((wet ? 11 : 16) / (Math.abs(k) + 0.00001)),
    ),
  )
  for (let j = L * 2 - 1; j >= 0; j--) {
    const i = j % L
    m[i] = Math.min(m[i], Math.sqrt(m[(i + 1) % L] ** 2 + (wet ? 17 : 24)))
  }
  return m
}
let limits = [speeds(false), speeds(true)]
export function limit(d: number, wet = false) {
  return limits[Number(wet)][index(d)]
}
// Keep V3 save IDs stable while displaying the new levels in riding order.
export const difficulties = [
  {
    id: 0,
    name: 'Principiante',
    pace: 0.834,
    throttle: 0.82,
    reaction: 0.235,
    risk: 0.35,
    mistake: 0.04,
  },
  {
    id: 1,
    name: 'Amateur',
    pace: 0.925,
    throttle: 0.916,
    reaction: 0.169,
    risk: 0.53,
    mistake: 0.027,
  },
  {
    id: 4,
    name: 'Avanzado',
    pace: 0.99,
    throttle: 0.982,
    reaction: 0.12,
    risk: 0.69,
    mistake: 0.019,
  },
  {
    id: 2,
    name: 'Profesional',
    pace: 1.045,
    throttle: 1,
    reaction: 0.087,
    risk: 0.83,
    mistake: 0.012,
  },
  {
    id: 5,
    name: 'Élite',
    pace: 1.107,
    throttle: 1,
    reaction: 0.056,
    risk: 0.965,
    mistake: 0.006,
  },
]
export const difficultyIds = [...difficulties.map((v) => v.id), 3]
export const difficultyNames = [
  ...difficulties.map((v) => v.name),
  'Adaptativo',
]
function level(c: Config) {
  if (c.difficulty !== 3)
    return difficulties.find((v) => v.id === c.difficulty) ?? difficulties[1]
  const score = clamp(c.adaptive + 1.55, 0.55, 4)
  const low = difficulties[Math.floor(score)],
    high = difficulties[Math.ceil(score)]
  const mix = (key: 'pace' | 'throttle' | 'reaction' | 'risk' | 'mistake') =>
    low[key] + (score % 1) * (high[key] - low[key])
  return {
    ...low,
    pace: mix('pace'),
    throttle: mix('throttle'),
    reaction: mix('reaction'),
    risk: mix('risk'),
    mistake: mix('mistake'),
  }
}
// Seeded per rider, so a replay/test can reproduce the same decisions.
function random(r: Racer) {
  r.rng = (Math.imul(r.rng, 1664525) + 1013904223) >>> 0
  return r.rng / 4294967296
}
export function gap(d: number) {
  return Math.abs(d) > L / 2 ? d - L * Math.round(d / L) : d
}
export function grid(cfg: Config, seed = 1) {
  if (active !== circuits[cfg.venue]) {
    loadLayout(cfg.venue)
    slope = gradients()
    curves = Array.from({ length: L }, (_, i) => bend(i))
    limits = [speeds(false), speeds(true)]
  }
  const ids = profiles.map((p) => p.id).filter((i) => i !== cfg.person)
  ids.splice(cfg.slot, 0, cfg.person)
  const settings = level(cfg)
  return ids.map((id, i) => {
    const p = profiles[id],
      local = id === cfg.person
    return {
      p,
      controller: (local ? 'local' : 'ai') as Controller,
      settings,
      d: -7 - i * 3,
      x: ((i % 3) - 1) * 3,
      v: 0,
      dx: 0,
      lean: 0,
      delay: local ? 0 : settings.reaction + ((id * 13) % 19) * 0.005,
      contact: 0,
      lastSeverity: 0,
      impact: 0,
      kick: 0,
      collisions: 0,
      excursions: 0,
      passes: 0,
      off: false,
      blocked: false,
      gear: 1,
      rpm: 0,
      load: 0,
      throttle: 0,
      pressure: 0,
      gripUsage: 0,
      done: 0,
      shiftTime: 0,
      pace: (1 - (1 - p.skill) * (1.12 - 0.69 * settings.risk)) * settings.pace,
      gas: 0,
      brake: 0,
      draft: 0,
      rng: (Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b)) >>> 0,
      decideAt: 0,
      target: ((i % 3) - 1) * 3,
      desired: 0,
      mistakeUntil: 0,
      checkAfter: 0,
      runWide: 0,
      passUntil: 0,
      passSide: 0,
      lastHit: new Float64Array(profiles.length).fill(-10),
      aheadOf: new Int8Array(profiles.length),
    }
  })
}
export type Racer = ReturnType<typeof grid>[number]
export function assistedBrake(
  r: Racer,
  cfg: Config & { braking: boolean },
  input: ControlInput,
) {
  if (!cfg.braking || r.blocked || r.v < 6) return
  const wet = cfg.weather === 3
  const safe = limit(r.d + Math.max(3, r.v * 0.33), wet) * (wet ? 0.935 : 0.955)
  const demand = clamp((r.v - safe + 1.6) / 3.2, 0, 1)
  input.gas *= 1 - demand
  input.brake = Math.max(input.brake, demand)
}
export function order(field: Racer[]) {
  return field.slice().sort((a, b) => b.d - a.d || a.done - b.done)
}

// Sample perception at rider-specific intervals. Physics and pressure on
// the throttle/brakes still evolve every 1/120 s between decisions.
function decide(r: Racer, field: Racer[], wet: boolean, t: number) {
  const { p, settings: s } = r
  r.decideAt = t + s.reaction * (0.55 + 0.25 * (1 - p.steady))
  const risk = (p.attack + s.risk) * 0.5
  const k = curves[index(r.d + Math.min(30, r.v * 0.45))]
  const nearCorner = Math.abs(k) > 0.009
  // Look through the turn: set up wide, aim for a later apex and use
  // the available width on exit. Keep space for other riders in traffic.
  const lane = ((p.id % 3) - 1) * (1.52 - 0.6 * s.risk)
  const exit = curves[index(r.d + Math.max(14, r.v * 0.72))]
  const entry = curves[index(r.d + Math.max(40, r.v * 1.52))]
  const apex = 0.59 * k + 0.41 * exit
  let target = clamp(apex * (216 + 62 * s.risk), -4.8, 4.8) + lane * 0.58
  if (!nearCorner && Math.abs(apex) < 0.006 && Math.abs(entry) > 0.008)
    target = -Math.sign(entry) * (2.6 + 1.6 * s.risk) + lane * 0.58
  if (t < 1.6) target = r.x
  const preview = 3 + r.v * s.reaction * 0.25
  const reference = limit(r.d + preview, wet)
  const opening = limit(r.d + preview + r.v * 0.24, wet) - reference
  let desired = reference * r.pace + clamp(opening, 0, 4) * s.risk
  let safeLeft = -6.55,
    safeRight = 6.55
  let ahead: Racer | undefined,
    space = 36,
    left = 0,
    right = 0,
    traffic = false
  r.draft = 0
  for (const o of field) {
    if (o === r || o.done) continue
    const dist = gap(o.d - r.d),
      side = o.x - r.x
    if (Math.abs(dist) > 36) continue
    if (dist > 2 && r.v > 25 && Math.abs(side) < 1.15)
      r.draft = Math.max(r.draft, (1 - dist / 36) * (1 - Math.abs(side) / 1.15))
    if (dist > 0 && dist < space && Math.abs(side) < 1.52) {
      space = dist
      ahead = o
    }
    if (dist > -5 && dist < 10 && Math.abs(side) < 3.1) {
      if (side < 0) left++
      else right++
    }
    if (dist > -12 && dist < 9 && Math.abs(side) < 3.2) traffic = true
    // Reserve the adjacent rider's projected lateral space during a pass.
    const reach = 3.1 + Math.min(3, Math.abs(o.v - r.v) * 0.39)
    if (Math.abs(dist) < reach && Math.abs(side) < 4.2 && t > 1) {
      const margin = 1.36 + (1 - risk) * 0.55
      if (side < 0)
        safeLeft = Math.max(safeLeft, o.x + margin + Math.max(0, o.dx) * 0.21)
      else
        safeRight = Math.min(safeRight, o.x - margin + Math.min(0, o.dx) * 0.21)
    }
  }
  // Late braking is more likely while fighting or in rain. One decision
  // per braking zone, followed by a period of reduced lateral control.
  if (r.d > r.checkAfter && nearCorner && r.v > 17 && !r.off) {
    r.checkAfter = r.d + 125
    const chance =
      s.mistake * (1.34 - p.steady) * (wet ? 1.55 : 1) * (traffic ? 1.65 : 1)
    if (random(r) < chance * 0.39) {
      r.mistakeUntil = t + 1.67 + random(r) * 0.68
      r.runWide = -Math.sign(k)
    }
  }
  if (ahead && t > 1.45 && !r.off) {
    const closing = r.v - ahead.v
    const attack = clamp(7 + closing * 1.04 + risk * 10, 7, 28)
    if (space < attack && t >= r.passUntil && closing > -0.9) {
      const canLeft = ahead.x > -4.7 && !left,
        canRight = ahead.x < 4.7 && !right
      if (canLeft || canRight) {
        r.passSide =
          canLeft && canRight ? (r.x < ahead.x ? -1 : 1) : canLeft ? -1 : 1
        r.passUntil = t + 0.95 + risk * 0.79
      }
    }
    if (t < r.passUntil) target = ahead.x + r.passSide * (2.08 - 0.43 * risk)
    if (
      space <
      2.6 +
        Math.max(0, closing) * (0.71 - 0.19 * risk) +
        r.v * (0.048 - 0.022 * risk)
    )
      desired = Math.min(desired, Math.max(2, ahead.v - 1.6))
  } else if (t < r.passUntil) target = r.target
  r.target = clamp(
    safeLeft < safeRight ? clamp(target, safeLeft, safeRight) : r.x,
    -6.5,
    6.5,
  )
  if (t < r.mistakeUntil && !r.off) {
    // Miss the apex on a tangent. Brake after the reaction delay and
    // temporarily lose cornering authority as the front tyre saturates.
    r.target = r.x
    desired = r.mistakeUntil - t > 1.17 ? r.v + 1 : Math.max(14, r.v - 6)
  }
  if (r.off) {
    r.mistakeUntil = 0
    // Match traffic on re-entry instead of cutting across the pack.
    const busy = r.x > 0 ? left : right
    r.target = Math.sign(r.x) * (busy ? 7.55 : 4.7)
    desired = busy ? 10 : 21
  }
  r.desired = desired
}
function ai(r: Racer, field: Racer[], wet: boolean, t: number): ControlInput {
  if (t >= r.decideAt) decide(r, field, wet, t)
  const error = r.desired - r.v
  const response = r.settings.risk
  const gas = clamp(
    0.27 + error * (0.17 + 0.15 * response) + 0.32 * response,
    0,
    r.settings.throttle,
  )
  const brake = clamp(-error * (0.36 + 0.22 * response), 0, 1)
  r.brake += clamp(brake - r.brake, -dt * 10, dt * (5 + 6 * response))
  r.gas += clamp(
    (r.brake > 0.03 ? 0 : gas) - r.gas,
    -dt * 10,
    dt * (3.4 + 5 * response),
  )
  return {
    gas: r.gas,
    brake: r.brake > 0.03 ? r.brake : 0,
    steer: clamp((r.target - r.x - r.dx * 0.126) * 0.334, -1, 1),
    shift: 0,
  }
}

// Separate the two contact patches on the shallowest axis. Apply a single
// impulse per collision, with independent cooldowns for each pair.
function collide(a: Racer, b: Racer, t: number) {
  const longitudinal = gap(b.d - a.d),
    lateral = b.x - a.x
  const depth = 1.99 - Math.abs(longitudinal),
    width = 0.82 - Math.abs(lateral)
  if (depth <= 0 || width <= 0) return
  const rear = longitudinal >= 0 ? a : b,
    front = rear === a ? b : a
  const side = Math.sign(lateral) || (a.p.id < b.p.id ? 1 : -1)
  const tail = depth < width * 1.35
  const closing = Math.max(0, rear.v - front.v)
  const squeeze = Math.max(0, (a.dx - b.dx) * side)
  if (tail) {
    rear.d -= depth + 0.001
  } else {
    const push = width * 0.5 + 0.002
    a.x = clamp(a.x - side * push, -9.98, 9.98)
    b.x = clamp(b.x + side * push, -9.98, 9.98)
  }
  if (t - a.lastHit[b.p.id] < 0.58) {
    if (tail) rear.v = Math.min(rear.v, front.v)
    return
  }
  const speed = Math.max(a.v, b.v)
  const severity = clamp(
    (tail
      ? closing * 0.071 + squeeze * 0.035
      : squeeze * 0.095 + closing * 0.021) +
      speed * 0.0024,
    0,
    1,
  )
  if (severity < 0.05) return
  const kick = (tail ? 1.4 : 2.1) + severity * 5.9
  for (const r of [a, b]) {
    const direction = r === a ? -side : side,
      other = r === a ? b : a
    r.lastHit[other.p.id] = t
    r.collisions++
    r.impact = Math.max(r.impact, severity)
    r.lastSeverity = severity
    r.contact = 0.52 + severity * 0.45
    r.dx = clamp(r.dx * 0.42 + direction * kick, -11, 11)
    r.kick = direction * severity
    r.load = clamp(r.load + severity * 0.75, -0.55, 1)
    r.passUntil = 0
  }
  const frontSpeed = front.v
  if (tail) {
    rear.v = Math.max(
      0,
      Math.min(rear.v, frontSpeed + 0.12 * closing) *
        (1 - 0.065 - 0.32 * severity),
    )
    front.v = Math.min(
      92,
      Math.max(0, frontSpeed * (1 - 0.025 - 0.13 * severity) + 0.09 * closing),
    )
  } else {
    a.v *= 1 - 0.036 - 0.255 * severity
    b.v *= 1 - 0.036 - 0.255 * severity
  }
}
export function tick(
  field: Racer[],
  t: number,
  cfg: Config,
  input: ControlInput,
  remote = new Map<number, ControlInput>(),
) {
  const wet = cfg.weather === 3,
    finish = cfg.laps * L
  for (const r of field) {
    r.contact = Math.max(0, r.contact - dt)
    r.impact *= 1 - dt * 3.75
    r.kick *= 1 - dt * 5.2
    if (r.controller !== 'ai') {
      r.draft = 0
      for (const o of field) {
        const dist = gap(o.d - r.d),
          side = Math.abs(o.x - r.x)
        if (!o.done && dist > 2 && dist < 36 && side < 1.15 && r.v > 25)
          r.draft = Math.max(r.draft, (1 - dist / 36) * (1 - side / 1.15))
      }
    }
    if (t < r.delay || r.done) continue
    const bot = r.controller === 'ai',
      cmd = bot
        ? ai(r, field, wet, t)
        : r.controller === 'local'
          ? input
          : (remote.get(r.p.id) ?? ai(r, field, wet, t))
    if (!bot) {
      r.gas = cmd.gas
      r.brake = cmd.brake
    }
    const spec = makers[r.p.brand],
      k = curves[index(r.d + 3)]
    const outside = Math.abs(r.x) > 7.95,
      grip = (wet ? 11.8 : 17.2) * spec.grip
    const speeds = [0, 26, 41, 55, 68, 81, 95]
    r.shiftTime -= dt
    const ratio = r.v / speeds[r.gear]
    const shift =
      !bot && cfg.manual
        ? cmd.shift
        : ratio > 0.97
          ? 1
          : r.gear > 1 && r.v < speeds[r.gear - 1] * 0.83
            ? -1
            : 0
    if (
      shift &&
      r.shiftTime <= 0 &&
      r.gear + shift >= 1 &&
      r.gear + shift <= 6
    ) {
      r.gear += shift
      r.shiftTime = 0.115
    }
    r.rpm = clamp(r.v / speeds[r.gear], 0.14, 1)
    // Combined tyre effort. Build hydraulic pressure and open the
    // throttle progressively, with quicker release when changing inputs.
    const brake = clamp(cmd.brake, 0, 1)
    const gas = brake > 0.02 ? 0 : clamp(cmd.gas, 0, 1)
    r.throttle += (gas - r.throttle) * dt * (gas > r.throttle ? 12 : 34)
    r.pressure += (brake - r.pressure) * dt * (brake > r.pressure ? 19 : 31)
    const lateral = Math.abs(k) * r.v * r.v
    const traction = Math.sqrt(
      1 - clamp(lateral / (grip * 1.23), 0, 0.944) ** 2,
    )
    const power =
      (spec.power * (11.2 + 2.6 * Math.sin(r.rpm * 2.7))) /
      (1 + (r.v / 73) ** 2)
    const launch = clamp(0.78 + r.v * 0.014, 0.78, 1)
    const drive =
      r.shiftTime > 0 || r.rpm >= 1
        ? 0
        : (1 - r.impact * 0.91) *
          r.throttle *
          power *
          (wet ? 0.83 : 1) *
          launch *
          traction
    const engineBrake =
      (1 - r.throttle) *
      (1 - r.pressure) *
      Math.min(1, r.v / 8) *
      (0.65 + r.rpm * 1.7)
    const drag =
      0.0007 * (1 - r.draft * 0.28) * r.v * r.v +
      0.48 +
      engineBrake +
      9.81 * slope[index(r.d)] +
      (outside ? Math.min(18, r.v * 0.95) : 0)
    if (r.blocked && Math.sign(r.x) * cmd.steer < -0.12) r.blocked = false
    const longitudinal = drive - r.pressure * grip * traction
    r.gripUsage = Math.hypot(longitudinal, lateral) / grip
    // Excess lateral demand scrubs speed on both player and AI tyres.
    const scrub = clamp((lateral - grip * 1.05) * 0.52, 0, wet ? 12 : 15)
    const accel = (r.blocked ? -14 : longitudinal) - drag - scrub
    r.load += (clamp(-accel / 16, -0.55, 1) - r.load) * dt * 9
    r.v = clamp(r.v + accel * dt, 0, 92)
    const centrifugal = k * r.v * r.v
    const slip = Math.sign(k) * Math.max(0, Math.abs(centrifugal) - grip)
    const drift = bot
      ? 0
      : clamp(centrifugal * (cfg.assist ? 0.19 : 0.39), -7, 7)
    const centering =
      !bot && cfg.assist && !outside && !r.contact
        ? -clamp(r.x * 0.52, -2.5, 2.5) * (1 - Math.abs(cmd.steer))
        : 0
    const authority = bot
      ? 1
      : clamp(1.13 - r.v * 0.0045 - r.pressure * 0.1, 0.68, 1)
    const desired =
      centering +
      cmd.steer * (outside ? 4 : 7.8 * authority) * (1 - r.impact * 0.74) -
      drift -
      slip * 0.32 +
      r.kick * (wet ? 6 : 4) +
      (t < r.mistakeUntil
        ? r.runWide * Math.min(wet ? 8.3 : 7.6, r.v * 0.38)
        : 0)
    r.dx += (desired - r.dx) * dt * (bot ? 5 : 7.5 - (2.8 * r.v) / 92)
    r.x = clamp(r.x + r.dx * Math.min(1, r.v / 6) * dt, -10, 10)
    if (Math.abs(r.x) > 9.98) {
      r.blocked = !bot && Math.sign(r.x) * cmd.steer >= -0.12
      r.x = Math.sign(r.x) * 9.85
      r.v = Math.min(r.v, 11)
      r.dx = -Math.sign(r.x) * 3
    }
    const lean = Math.atan(
      (centrifugal + r.dx * Math.min(1, r.v / 10) * 1.65) / 9.81,
    )
    const roll = clamp(lean + r.kick * 0.31, -1.03, 1.03) - r.lean
    const rollRate = wet ? 2.45 : 3.18
    r.lean += clamp(roll * 7.3, -rollRate, rollRate) * dt
    // Progress is measured on the centreline. Travelling wide lengthens
    // a corner, and a lateral change consumes some of the forward velocity.
    const pathFactor = clamp(1 - k * r.x, 0.86, 1.14)
    const forward = r.v * Math.cos(Math.atan2(r.dx, r.v + 9))
    r.d += (forward / pathFactor) * dt

    if (r.d >= finish) {
      r.done = t - (r.d - finish) / Math.max(0.01, r.v)
      r.d = finish
    }
  }
  for (let i = 0; i < field.length; i++)
    for (let j = 0; j < i; j++) {
      const a = field[i],
        b = field[j]
      if (a.done || b.done) continue
      const d = a.d - b.d
      // Only count an overtake after a complete bike length is clear.
      if (Math.abs(d) > 2.1) {
        const side = Math.sign(d)
        if (t > 5 && a.aheadOf[b.p.id] === -side) (side > 0 ? a : b).passes++
        a.aheadOf[b.p.id] = side
        b.aheadOf[a.p.id] = -side
      }
      collide(a, b, t)
    }
  for (const r of field) {
    const x = Math.abs(r.x)
    if (!r.off && x >= 7.95) {
      r.off = true
      r.excursions++
      r.decideAt = 0
      r.passUntil = 0
    }
    if (r.off && x < 7.2) {
      r.off = false
      r.decideAt = 0
    }
  }
}
