import * as T from 'three'
import {
  grid,
  assistedBrake,
  profiles,
  gap,
  difficultyNames,
  difficultyIds,
  makers,
  defaults,
  tick,
  order,
  limit,
  dt,
  clamp,
} from './race'
import {
  L,
  pos,
  yaw,
  elevation,
  circuits,
  homeTrack,
  bend,
  active as track,
} from './track'
import { circuit, studio } from './environment'
import { controls } from './controls'
import { engine } from './sound'
import {
  arrange,
  award,
  finishField,
  ghostAt,
  isSolo,
  nextStage,
  qualify,
  rolling,
  splitTimer,
  stages,
  validRun,
  type Stage,
  type Run,
} from './modes'
import { bike, display, fetchModel, ghostBike } from './bike'
const $ = (s: string) => document.getElementById(s)!
const header = document.querySelector('header')!
let prefs = { ...defaults, quality: 0, sound: false, braking: false }
try {
  Object.assign(prefs, JSON.parse(localStorage.neonV3 || '{}'))
} catch {}
if (!Number.isInteger(prefs.venue) || !circuits[prefs.venue])
  prefs.venue = homeTrack
function save() {
  try {
    localStorage.neonV3 = JSON.stringify(prefs)
  } catch {}
}
let cfg = { ...prefs },
  field = grid(cfg, Math.floor(Math.random() * 4294967296))
let me = field[cfg.slot] ?? field[0]
const camera = new T.PerspectiveCamera(42, 1, 0.045, 850)
const show = studio()
let world: ReturnType<typeof circuit>,
  models: ReturnType<typeof bike>[] = []
let state = 'home',
  angle = -1.05,
  zoom = 1,
  spin = true,
  preview: T.Group,
  clock = 0,
  carry = 0,
  grade = 2,
  finishTime = 0
let motor: ReturnType<typeof engine> | undefined
function sound() {
  if (prefs.sound && !motor) motor = engine()
  $('sound').textContent = prefs.sound ? 'SONIDO ON' : 'SONIDO OFF'
}
const control = controls(pause, () => {
  prefs.sound = !prefs.sound
  sound()
  save()
})
function screen(next: string) {
  state = next
  control.reset()
  const active = ['race', 'pause', 'results'].includes(state)
  header.hidden = active || state !== 'home'
  $('driver').hidden = active || state === 'settings'
  $('panel').hidden = !['config', 'settings'].includes(state)
  $('home').hidden = state !== 'home'
  $('hud').hidden = state !== 'race'
  $('overlay').hidden = !['pause', 'results'].includes(state)
  $('restart').hidden = state !== 'pause'
  document.body.dataset.screen = state
  ;(document.activeElement as HTMLElement)?.blur()
  if (state !== 'race') motor?.(false, me, field, false)
}
const roster = $('name') as HTMLSelectElement
for (const p of profiles)
  roster.add(new Option('#' + p.number + '  ' + p.name, String(p.id)))
roster.onchange = () => select(roster.selectedIndex - prefs.person)
let showRider = true
const riderToggle = document.createElement('button')
riderToggle.id = 'toggleRider'
riderToggle.textContent = 'Ver solo moto'
riderToggle.onclick = () => {
  showRider = !showRider
  updateDisplay()
}
$('driver').append(riderToggle)
function updateDisplay() {
  riderToggle.textContent = showRider ? 'Ver solo moto' : 'Ver con piloto'
  for (const obj of preview.children)
    if (!['Frame', 'Body', 'Front', 'Rear', 'Fork'].includes(obj.name))
      obj.visible = showRider
}
function select(n = 0) {
  prefs.person = (prefs.person + n + 22) % 22
  const p = profiles[prefs.person],
    spec = makers[p.brand]
  $('brand').textContent = p.team
  roster.selectedIndex = prefs.person
  roster.disabled = false
  $('stats').textContent =
    spec.name +
    ' ' +
    spec.model +
    '  ·  POTENCIA ' +
    Math.round(spec.power * 95) +
    '   ·   AGARRE ' +
    Math.round(spec.grip * 95)
  if (preview) show.remove(preview)
  preview = display(p)
  updateDisplay()
  show.add(preview)
  save()
}
let stage: Stage = 'quick'
let seed = 1
let timer = splitTimer(1)
let startingGrid: number[] = []
let sprintPoints: number[] = []
let record: Run | null = null
let echo: T.Mesh | undefined
const bestKey = () =>
  [
    'neonTrial1',
    cfg.venue,
    cfg.weather,
    me.p.brand,
    Number(cfg.manual),
    Number(cfg.assist),
    Number(cfg.braking),
  ].join('-')
function openEvent(choice: Stage) {
  stage = choice
  panel(false)
}
function setupSession() {
  const solo = isSolo(stage)
  seed = Math.floor(Math.random() * 4294967296)
  if (solo || stage === 'sprint') cfg.laps = 1
  if (solo) cfg.slot = 0
  else if (stage !== 'quick') cfg.slot = startingGrid.indexOf(cfg.person)
  else if (cfg.slot < 0) cfg.slot = Math.floor(Math.random() * 22)
  field = grid(cfg, seed)
  me = field[cfg.slot]
  if (solo) field = [rolling(me)]
  else if (stage !== 'quick') field = arrange(field, startingGrid)
  if (stage === 'qualifying') {
    startingGrid = []
    sprintPoints = []
  }
  timer = splitTimer(cfg.laps)
  record = null
  if (echo) {
    echo.removeFromParent()
    ;(echo.material as T.Material).dispose()
    echo = undefined
  }
  if (stage === 'time') {
    try {
      const data = JSON.parse(localStorage.getItem(bestKey()) || 'null')
      if (validRun(data)) record = data
    } catch {}
    if (record) echo = ghostBike(me.p)
  }
  $('raceLabel').textContent = solo ? 'SECTOR' : 'POSICIÓN'
  $('positions').hidden = solo
  $('split').hidden = !solo
  $('session').textContent = track.title + ' · ' + stages[stage]
}

function panel(settings: boolean) {
  screen(settings ? 'settings' : 'config')
  $('subtitle').textContent = settings
    ? 'AJUSTES'
    : (stage === 'qualifying'
        ? 'FIN DE SEMANA GP'
        : stages[stage].toUpperCase()) + ' / 2026'
  const noteMode = $('modeNote')
  noteMode.hidden = settings || stage === 'quick'
  noteMode.textContent =
    stage === 'time'
      ? 'Vuelta lanzada en solitario. Mantente en pista para guardar tu fantasma y batir tu marca.'
      : 'Clasificación a una vuelta, sprint de una vuelta y carrera. La clasificación fija ambas salidas.'
  $('circuitCard').hidden = settings
  $('options').replaceChildren()
  function choice(
    label: string,
    items: string[],
    index: number,
    set: (i: number) => void,
  ) {
    const row = document.createElement('label'),
      list = document.createElement('select')
    row.textContent = label
    for (const value of items) list.add(new Option(value))
    list.selectedIndex = index
    list.onchange = () => {
      set(list.selectedIndex)
      save()
    }
    row.append(list)
    $('options').append(row)
  }
  if (settings) {
    choice(
      'Gráficos',
      ['Automático', 'Bajo', 'Alto', 'Ultra'],
      prefs.quality,
      (v) => (prefs.quality = v),
    )
    choice('Sonido', ['Desactivado', 'Activado'], Number(prefs.sound), (v) => {
      prefs.sound = !!v
      sound()
    })
  } else {
    if (stage !== 'time')
      choice(
        stage === 'qualifying' ? 'Vueltas GP' : 'Vueltas',
        ['1', '3', '5'],
        [1, 3, 5].indexOf(prefs.laps),
        (v) => (prefs.laps = [1, 3, 5][v]),
      )
    if (stage === 'quick')
      choice(
        'Salida',
        ['Primera', 'Intermedia', 'Última', 'Aleatoria'],
        [0, 11, 21, -1].indexOf(prefs.slot),
        (v) => (prefs.slot = [0, 11, 21, -1][v]),
      )
    if (stage !== 'time') {
      choice(
        'Rivales',
        difficultyNames,
        difficultyIds.indexOf(prefs.difficulty),
        (v) => {
          prefs.difficulty = difficultyIds[v]
          explain()
        },
      )
      const note = document.createElement('small')
      note.id = 'difficultyNote'
      function explain() {
        note.textContent = [
          'Ritmo tranquilo. Frenadas tempranas y más errores.',
          'Ritmo medio. Adelantamientos con margen.',
          'Más rebufo y duelos en las frenadas.',
          'Reacciones rápidas y trazadas precisas.',
          'Máxima aceleración y frenadas al límite.',
          'Ajusta el nivel entre carreras según tu posición final.',
        ][difficultyIds.indexOf(prefs.difficulty)]
      }
      explain()
      $('options').append(note)
    }
    choice(
      'Ambiente',
      ['Mañana', 'Mediodía', 'Atardecer', 'Lluvia'],
      prefs.weather,
      (v) => (prefs.weather = v),
    )
  }
  choice(
    'Dirección',
    ['Manual', 'Asistida'],
    Number(prefs.assist),
    (v) => (prefs.assist = !!v),
  )
  choice(
    'Cambio',
    ['Automático', 'Manual'],
    Number(prefs.manual),
    (v) => (prefs.manual = !!v),
  )
  choice(
    'Frenada',
    ['Manual', 'Asistida'],
    Number(prefs.braking),
    (v) => (prefs.braking = !!v),
  )
  $('accept').textContent = settings
    ? 'Guardar'
    : stage === 'qualifying'
      ? 'Clasificar'
      : stage === 'time'
        ? 'Iniciar vuelta'
        : 'Salir a pista'
  if (settings) $('accept').focus()
  else venue.focus({ preventScroll: true })
  $('panel').scrollTop = 0
}
function begin() {
  const change = cfg.venue !== prefs.venue
  cfg = { ...prefs }
  setupSession()
  turns = cornerGuide()
  clearIncidents()
  for (const m of models) world.scene.remove(m.group)
  if (!world || change) {
    world?.dispose()
    world = circuit()
    layout = raceMap()
  }
  models = field.map((r) => bike(r))
  for (const m of models) world.scene.add(m.group)
  if (echo) world.scene.add(echo)
  world.weather(cfg.weather)
  world.sun.castShadow = grade === 2 && cfg.weather !== 3
  clock = isSolo(stage) ? 0 : -3.2 - Math.random() * 1.5
  carry = 0
  finishTime = 0
  $('shifts').hidden = !cfg.manual
  sound()
  screen('race')
}
function pause() {
  if (state === 'race') {
    screen('pause')
    $('status').textContent = track.title.toUpperCase()
    $('title').textContent = 'PAUSA'
    $('results').replaceChildren()
    scoreLine(stages[stage], fmt(Math.max(0, clock)))
    scoreLine('Dirección', cfg.assist ? 'Asistida' : 'Manual')
    scoreLine('Frenada', cfg.braking ? 'Asistida' : 'Manual')
    scoreLine('Cambio', cfg.manual ? 'Manual' : 'Automático')
    const help = document.createElement('p')
    help.textContent = $('pad').hidden
      ? '← → Dirección · ↑ Gas · ↓ Freno · Q / E Marchas · P Pausa'
      : 'Gira con el joystick izquierdo y mantén GAS o FRENO con la derecha.'
    $('results').append(help)
    $('resume').textContent = 'Continuar'
    $('resume').focus()
  } else if (state === 'pause') screen('race')
  else if (state !== 'home') screen('home')
}
const fmt = (n: number) => {
  if (!Number.isFinite(n)) return 'Sin tiempo'
  const units = Math.round(n * 100)
  return (
    Math.floor(units / 6000) +
    ':' +
    ((units % 6000) / 100).toFixed(2).padStart(5, '0')
  )
}
function scoreLine(label: string, value: string, mine = false) {
  const row = document.createElement('div')
  const a = document.createElement('span'),
    b = document.createElement('b')
  a.textContent = label
  b.textContent = value
  if (mine) row.className = 'mine'
  row.append(a, b)
  $('results').append(row)
}
function eventResults() {
  const run = timer.run
  $('results').replaceChildren()
  $('status').textContent =
    stages[stage].toUpperCase() + ' / ' + track.title.toUpperCase()
  $('resume').textContent =
    stage === 'time'
      ? 'Otra vuelta'
      : stage === 'qualifying'
        ? 'Disputar sprint'
        : stage === 'sprint'
          ? 'Salir al Gran Premio'
          : 'Repetir fin de semana'
  if (stage === 'time') {
    const clean = me.excursions === 0
    const pb = clean && (!record || run.time < record.time)
    let stored = false
    if (pb && validRun(run)) {
      try {
        localStorage.setItem(bestKey(), JSON.stringify(run))
        stored = true
      } catch {}
    }
    $('title').textContent = fmt(run.time)
    scoreLine(
      !clean
        ? 'Fuera de pista · vuelta no válida'
        : pb
          ? 'Mejor vuelta'
          : 'Vuelta válida',
      pb
        ? stored
          ? 'Fantasma guardado'
          : 'Sin guardar'
        : record
          ? signed(run.time - record.time)
          : '',
      pb,
    )
    run.sectors.forEach((v, i) =>
      scoreLine(
        'Sector ' + (i + 1),
        fmt(v) + (record ? '   ' + signed(v - record.sectors[i]) : ''),
        !!record && v < record.sectors[i],
      ),
    )
    if (record) scoreLine('Referencia', fmt(record.time))
  } else if (stage === 'qualifying') {
    const rivals = qualify(cfg, seed)
    const lineup = [...rivals, me].sort(
      (a, b) =>
        (a === me ? (me.excursions ? Infinity : run.time) : a.done) -
        (b === me ? (me.excursions ? Infinity : run.time) : b.done),
    )
    startingGrid = lineup.map((r) => r.p.id)
    $('title').textContent = 'Parrilla · P' + (lineup.indexOf(me) + 1)
    scoreLine(
      'Tu vuelta',
      me.excursions ? 'Invalidada · sales último' : fmt(run.time),
      true,
    )
    lineup.forEach((r, i) =>
      scoreLine(
        i + 1 + '. ' + r.p.name,
        r === me ? (me.excursions ? 'Sin tiempo' : fmt(run.time)) : fmt(r.done),
        r === me,
      ),
    )
  } else {
    const finishers = finishField(field, cfg, clock),
      rank = finishers.indexOf(me) + 1
    const points = award(finishers, stage === 'sprint')
    $('title').textContent = 'P' + rank + '  ·  ' + fmt(me.done)
    if (stage === 'sprint') {
      sprintPoints = points
      scoreLine(
        'Salida del GP',
        'P' + (startingGrid.indexOf(me.p.id) + 1),
        true,
      )
      finishers.forEach((r, i) =>
        scoreLine(i + 1 + '. ' + r.p.name, points[r.p.id] + ' pts', r === me),
      )
    } else {
      const total = points.map((p, i) => p + sprintPoints[i])
      const overall = finishers
        .slice()
        .sort((a, b) => total[b.p.id] - total[a.p.id])
      scoreLine(
        'Sprint + GP · P' + (overall.indexOf(me) + 1),
        total[me.p.id] + ' puntos',
        true,
      )
      overall.forEach((r, i) =>
        scoreLine(
          i + 1 + '. ' + r.p.name,
          sprintPoints[r.p.id] + ' + ' + points[r.p.id] + ' = ' + total[r.p.id],
          r === me,
        ),
      )
    }
  }
  $('results').scrollTop = 0
  $('resume').focus()
}
function again() {
  if (state === 'results') {
    stage = nextStage(stage)
    begin()
  } else pause()
}
const signed = (value: number) =>
  (value >= 0 ? '+' : '−') + Math.abs(value).toFixed(2) + ' s'

function result() {
  screen('results')
  if (stage !== 'quick') return eventResults()
  const sorted = order(field),
    rank = sorted.indexOf(me) + 1
  const key =
    'neonPace4-' +
    Number(cfg.braking) +
    '-' +
    track.title +
    '-' +
    [
      cfg.laps,
      cfg.weather,
      cfg.slot,
      cfg.assist,
      cfg.manual,
      cfg.difficulty,
      me.p.brand,
    ].join('-')
  let best = me.done
  try {
    best = Math.min(Number(localStorage.getItem(key)) || best, best)
    localStorage.setItem(key, String(best))
  } catch {}
  if (cfg.difficulty === 3) {
    prefs.adaptive = clamp(prefs.adaptive + (11.5 - rank) / 31, -1, 3)
    save()
  }
  $('status').textContent =
    'RÉCORD ' + fmt(best) + ' · ' + track.title.toUpperCase()
  $('title').textContent = 'P' + rank + ' / 22    ' + fmt(me.done)
  $('resume').textContent = 'Repetir'
  const stats = document.createElement('small')
  stats.className = 'summary'
  stats.textContent =
    me.passes +
    ' adelantamientos · ' +
    me.collisions +
    ' contactos · ' +
    me.excursions +
    ' salidas'
  $('results').replaceChildren(stats)
  let prev = 0
  timer.lengths.forEach((v, i) => {
    scoreLine('Vuelta ' + (i + 1), fmt(v - prev))
    prev = v
  })
  sorted.forEach((r, i) => {
    const row = document.createElement('div')
    row.innerHTML =
      '<div>' +
      (i + 1) +
      '. ' +
      r.p.name +
      '</div><div>' +
      (r.done ? fmt(r.done) : 'En pista') +
      '</div>'
    if (r === me) row.className = 'mine'
    $('results').append(row)
  })
  $('resume').focus()
}
$('back').onclick = $('exit').onclick = () => screen('home')
$('pause').onclick = pause
$('resume').onclick = again
$('restart').onclick = () => begin()
$('accept').onclick = () => (state === 'settings' ? screen('home') : begin())
const map = ($('map') as HTMLCanvasElement).getContext('2d')!
// Fit each layout independently without stretching its proportions.
function diagram(
  points: number[][],
  width: number,
  height: number,
  inset: number,
) {
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...zs),
    bottom = Math.max(...zs)
  const scale = Math.min(
    (width - 2 * inset) / (right - left),
    (height - 2 * inset) / (bottom - top),
  )
  function project(x: number, z: number): [number, number] {
    return [
      width / 2 + (x - (left + right) / 2) * scale,
      height / 2 + (z - (top + bottom) / 2) * scale,
    ]
  }
  const road = new Path2D()
  for (const [x, z] of points) road.lineTo(...project(x, z))
  road.closePath()
  return { project, road }
}
const venue = $('venue') as HTMLSelectElement
circuits.forEach((c, i) =>
  venue.add(
    new Option(
      String(i + 1).padStart(2, '0') +
        ' · ' +
        c.gp +
        ' / ' +
        (c.title === c.gp ? 'Cheste' : c.title),
      String(i),
    ),
  ),
)
function updateVenue() {
  const c = circuits[prefs.venue]
  venue.selectedIndex = prefs.venue
  const stats =
    (c.length / 1000).toFixed(3).replace('.', ',') +
    ' KM  /  ' +
    c.turns +
    ' CURVAS'
  $('venueName').textContent = '2026  /  ' + c.name.toUpperCase()
  $('venueTitle').textContent = c.title.toUpperCase()
  $('venueTitle').style.fontSize = Math.min(1, 8 / c.title.length) + 'em'
  $('venueStats').textContent = stats + '  /  22 PILOTOS'
  $('trackInfo').textContent = stats
  $('trackName').textContent = c.name
  const canvas = $('trackPreview') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const { road, project } = diagram(c.points, canvas.width, canvas.height, 10)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#72fff1'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.stroke(road)
  ctx.fillStyle = '#ff3861'
  ctx.beginPath()
  ctx.arc(...project(c.points[0][0], c.points[0][1]), 7, 0, 2 * Math.PI)
  ctx.fill()
}
venue.onchange = () => {
  prefs.venue = venue.selectedIndex
  updateVenue()
  save()
}
updateVenue()
function raceMap() {
  const points = []
  for (let i = 0; i < L; i += 5) {
    const p = pos(i)
    points.push([p.x, p.z])
  }
  return diagram(points, 370, 180, 14)
}
let layout = raceMap()
function xy(d: number) {
  const p = pos(d)
  return layout.project(p.x, p.z)
}
const alertLine = document.createElement('div')
alertLine.id = 'incident'
$('hud').append(alertLine)
let alertUntil = 0,
  priority = 0
const hitCounts = new Uint16Array(22),
  offCounts = new Uint16Array(22)
function clearIncidents() {
  hitCounts.fill(0)
  offCounts.fill(0)
  alertUntil = priority = 0
  alertLine.textContent = ''
}
function incidents() {
  for (const r of field) {
    const id = r.p.id,
      hit = r.collisions > hitCounts[id],
      outside = r.excursions > offCounts[id]
    if (!hit && !outside) continue
    hitCounts[id] = r.collisions
    offCounts[id] = r.excursions
    if (r === me) {
      if (hit) control.vibrate(r.lastSeverity)
      continue
    }
    const distance = gap(r.d - me.d)
    if (distance < -12 || distance > 145) continue
    const importance = outside ? 3 : 2
    if (clock < alertUntil && importance <= priority) continue
    alertLine.textContent =
      '#' +
      r.p.number +
      ' ' +
      r.p.name +
      ' · ' +
      (outside ? 'Salida de pista' : 'Contacto')
    alertUntil = clock + 2.35
    priority = importance
  }
  if (clock >= alertUntil) alertLine.textContent = ''
}
// Scan for braking zones once per circuit, outside the render loop.
function cornerGuide() {
  const hints: { d: number; side: number; speed: number }[] = []
  for (let i = 0; i < L; i += 4) {
    const k = bend(i)
    if (Math.abs(k) < 0.008) continue
    const prev = hints[hints.length - 1],
      speed = limit(i, cfg.weather === 3)
    if (prev && i - prev.d < 100 && prev.side === Math.sign(k)) {
      if (speed < prev.speed) {
        prev.d = i
        prev.speed = speed
      }
    } else hints.push({ d: i, side: Math.sign(k), speed })
  }
  return hints
}
let turns: ReturnType<typeof cornerGuide> = []
function updateGuide() {
  const node = $('guide')
  const d = (me.d + L) % L
  const corner = turns.find((t) => t.d > d) ?? turns[0]
  if (!corner) return
  const distance = (corner.d - d + L) % L
  const show =
    clock >= 0 &&
    distance < Math.min(295, Math.max(85, me.v * 4.4)) &&
    me.d + distance < cfg.laps * L
  node.hidden = !show
  if (!show) return
  const urgent = me.v > limit(me.d + me.v * 0.45, cfg.weather === 3) + 1
  node.classList.toggle('urgent', urgent)
  node.textContent =
    (corner.side > 0 ? '↱ ' : '↰ ') +
    Math.ceil(distance / 5) * 5 +
    ' m   ·   ' +
    Math.round(corner.speed * 3.6) +
    ' km/h'
}
function hud() {
  incidents()
  updateGuide()
  $('rpm').classList.toggle('high', me.rpm > 0.9)
  $('gear').classList.toggle('high', me.rpm > 0.9)
  const wet = cfg.weather === 3
  $('lights').textContent =
    clock < 0
      ? '● '.repeat(Math.min(5, Math.max(1, Math.floor((clock + 3.3) * 2) + 1)))
      : clock < 0.8 && !isSolo(stage)
        ? '¡YA!'
        : ''
  $('speed').textContent = Math.round(me.v * 3.6).toString()
  $('time').textContent = fmt(Math.max(0, clock))
  $('lap').textContent =
    'VUELTA ' +
    Math.min(cfg.laps, Math.max(1, 1 + Math.floor(me.d / L))) +
    ' / ' +
    cfg.laps
  const sorted = order(field),
    rank = sorted.indexOf(me)
  $('place').textContent = rank + 1 + ' / 22'
  const first = clamp(rank - 1, 0, 19)
  const panel = $('positions')
  const list = sorted.slice(first, first + 3)
  const signature =
    list.map((r) => r.p.id).join('-') + '/' + first + '/' + me.p.id
  if (panel.dataset.key !== signature) {
    panel.dataset.key = signature
    panel.replaceChildren(
      ...list.map(({ p }, i) => {
        const row = document.createElement('div')
        const place = document.createElement('b')
        place.textContent = String(first + i + 1)
        row.append(
          place,
          p.name[0] + '. ' + p.name.split(' ').slice(1).join(' '),
        )
        row.style.borderLeftColor = '#' + p.paint.toString(16).padStart(6, '0')
        if (p === me.p) row.className = 'local'
        return row
      }),
    )
  }
  if (isSolo(stage)) {
    const current = timer.elapsed(clock)
    $('place').textContent =
      'S' + Math.min(3, timer.run.sectors.length + 1) + ' / 3'
    $('time').textContent = fmt(current)
    $('lap').textContent =
      stage === 'qualifying' ? 'CLASIFICACIÓN' : 'CONTRARRELOJ'
    const split = $('split')
    split.className = ''
    if (me.excursions) split.textContent = 'VUELTA NO VÁLIDA'
    else if (!timer.started()) split.textContent = 'CRUZA LA META'
    else if (record) {
      const offset = ghostAt(record, current, me.d).delta
      split.className = offset < 0 ? 'ahead' : 'behind'
      split.textContent = signed(offset) + '  ·  ' + fmt(record.time)
    } else {
      const times = timer.run.sectors
      split.textContent = times.length
        ? 'S' + times.length + '  ' + fmt(times[times.length - 1])
        : 'VUELTA LANZADA'
    }
  }
  const grip = $('grip')
  grip.style.width = Math.min(100, me.gripUsage * 100) + '%'
  grip.classList.toggle('hot', me.gripUsage > 1)
  $('gear').textContent = String(me.gear)
  $('rpm').style.width = me.rpm * 100 + '%'
  $('hint').textContent =
    clock < 0
      ? 'MANTÉN EL ACELERADOR'
      : me.blocked
        ? me.x > 0
          ? '← GIRA A LA IZQUIERDA'
          : 'GIRA A LA DERECHA →'
        : me.contact > 0
          ? me.lastSeverity > 0.58
            ? 'IMPACTO FUERTE'
            : 'CONTACTO'
          : Math.abs(me.x) > 7.95
            ? 'VUELVE A PISTA'
            : me.v > limit(me.d + me.v * 0.45, wet) + 1
              ? cfg.braking
                ? 'FRENO ASISTIDO'
                : 'FRENA'
              : me.v < 1
                ? 'ACELERA'
                : me.draft > 0.34
                  ? 'REBUFO'
                  : ''
  map.clearRect(0, 0, 370, 180)
  map.strokeStyle = '#090920'
  map.lineWidth = 11
  map.stroke(layout.road)
  map.strokeStyle = '#c9e8ff'
  map.lineWidth = 5
  map.stroke(layout.road)
  const [fx, fz] = xy(0)
  map.fillStyle = '#ffdc66'
  map.fillRect(fx - 5, fz - 5, 10, 10)
  for (const r of [...field, me]) {
    map.fillStyle = r === me ? '#ff2056' : '#57ffff'
    map.beginPath()
    map.arc(...xy(r.d), r === me ? 11 : 4, 0, 7)
    map.fill()
    if (r === me) {
      map.lineWidth = 3
      map.strokeStyle = 'white'
      map.stroke()
    }
  }
  if (!me.contact && Math.abs(me.x) > 7 && me.v > 6) control.vibrate(0.18)
}
function drive(delta: number) {
  carry += delta
  while (carry >= dt) {
    carry -= dt
    clock += dt
    if (clock >= 0) {
      const input = control.read()
      assistedBrake(me, cfg, input)
      tick(field, clock, cfg, input)
      timer.measure(me, clock)
    }
    if (me.done) {
      finishTime = me.done
      break
    }
  }
  const scene = world.scene
  field.forEach((r, i) => {
    const m = models[i]
    const dist = Math.abs(r.d - me.d),
      near = Math.abs(dist - L * Math.round(dist / L))
    m.group.visible = near < 310 && (!r.done || r === me)
    if (!m.group.visible) return
    m.group.position.copy(pos(r.d, r.x))
    m.group.rotation.order = 'YXZ'
    m.group.rotation.y = yaw(r.d) - Math.atan2(r.dx, r.v + 9) - r.kick * 0.083
    m.group.rotation.x = Math.atan(
      (elevation(r.d + 1) - elevation(r.d - 1)) * 0.5,
    )
    m.move(r === me ? 0 : Math.max(0.01, near), grade, cfg.weather === 3)
  })
  if (echo && record) {
    const t = timer.elapsed(clock),
      other = ghostAt(record, t, me.d)
    const distance = other.d - me.d
    echo.visible =
      timer.started() && t < record.time && distance > 1.3 && distance < 240
    if (echo.visible) {
      echo.position.copy(
        pos(other.d, other.x, 0.076 * (1 - Math.cos(other.lean))),
      )
      echo.rotation.set(0, yaw(other.d), -other.lean, 'YXZ')
    }
  }
  const d = me.d,
    x = me.x,
    jitter =
      (Math.abs(x) > 7
        ? Math.sin(clock * 115) * 0.04 * Math.min(1, me.v / 9)
        : 0) +
      me.impact * 0.081 * Math.sin(clock * 54)
  camera.fov = 52 + me.v * 0.214 + (camera.aspect < 1 ? 10 : 0)
  camera.position.copy(
    pos(
      d - 3.63 + me.load * 0.15,
      x - me.kick * 0.24,
      1.83 + me.load * 0.15 + jitter,
    ),
  )
  camera.lookAt(pos(d + 7, x * 0.92, 0.76))
  camera.rotateZ(-me.lean * 0.095 + me.kick * 0.051)
  world.update(camera.position, clock, field)
  hud()
  motor?.(cfg.sound, me, field, cfg.weather === 3)
  if (finishTime) result()
  return scene
}
function garage(delta: number) {
  const pad = navigator.getGamepads?.()[0]
  if (pad && Math.abs(pad.axes[0]) > 0.15) {
    spin = false
    angle += pad.axes[0] * delta * 2
  }
  if (pad && Math.abs(pad.axes[3]) > 0.15)
    zoom = clamp(zoom + pad.axes[3] * delta, 0.64, 1.3)
  if (spin) angle += delta * 0.085
  const narrow = camera.aspect <= 1
  const r =
    zoom *
    (narrow
      ? Math.max(5.85, 3.22 / camera.aspect)
      : Math.max(3.75, 4.66 / camera.aspect))
  camera.fov = 39
  camera.position.set(r * Math.sin(angle), 1.04, -r * Math.cos(angle))
  camera.lookAt(0, showRider ? 0.735 : 0.565, 0)
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    narrow ? 0 : -innerWidth * 0.18,
    narrow ? innerHeight * 0.234 : 0,
    innerWidth,
    innerHeight,
  )
  return show
}
async function setup() {
  if ('gpu' in navigator) {
    try {
      const { WebGPURenderer } = await import('three/webgpu')
      const gpu = new WebGPURenderer({ antialias: true })
      await gpu.init()
      if ('isWebGPUBackend' in gpu.backend) {
        gpu.render(show, camera)
        return gpu
      }
      gpu.dispose()
    } catch (e) {
      console.warn('WebGPU', e)
    }
  }
  return new T.WebGLRenderer({ antialias: true })
}
async function boot() {
  $('sound').textContent = prefs.sound ? 'SONIDO ON' : 'SONIDO OFF'
  await fetchModel(0)
  select()
  let renderer = await setup()
  function attachRenderer() {
    const canvas = renderer.domElement as HTMLCanvasElement
    document.body.prepend(canvas)
    renderer.shadowMap.enabled = true
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    document.body.dataset.renderer =
      renderer instanceof T.WebGLRenderer ? 'WebGL' : 'WebGPU'
    let prevX = 0,
      pinch = 0
    const fingers = new Map<number, number>()
    const width = () =>
      Math.abs(
        Array.from(fingers.values())[0] - Array.from(fingers.values())[1],
      )
    canvas.onlostpointercapture = (e) => fingers.delete(e.pointerId)
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      spin = false
      prevX = e.clientX
      fingers.set(e.pointerId, e.clientX)
      pinch = width()
    }
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        fingers.set(e.pointerId, e.clientX)
        if (fingers.size === 2) {
          zoom = clamp(zoom + (pinch - width()) * 0.003, 0.64, 1.3)
          pinch = width()
        } else angle -= (e.clientX - prevX) * 0.013
        prevX = e.clientX
      }
    }
    canvas.onwheel = (e) => (zoom = clamp(zoom + e.deltaY * 0.001, 0.64, 1.3))
  }
  attachRenderer()
  // Some adapters slow down as soon as the field starts moving.
  // Switch at most once, only in automatic quality and with the tab visible.
  let attempted = false
  function switchToWebGL() {
    attempted = true
    const gpu = renderer
    let gl: T.WebGLRenderer
    try {
      gl = new T.WebGLRenderer({ antialias: true })
    } catch {
      return
    }
    // Three.js keeps material disposal callbacks on the previous backend.
    // Release that scene before disposing its pipelines. Preserve the running
    // race, rider rigs and camera while rebuilding only track-owned objects.
    echo?.removeFromParent()
    if (echo) {
      ;(echo.material as T.Material).dispose()
      echo = ghostBike(me.p)
    }
    for (const model of models) world.scene.remove(model.group)
    world.dispose()
    renderer = gl
    world = circuit()
    for (const model of models) world.scene.add(model.group)
    if (echo) world.scene.add(echo)
    world.weather(cfg.weather)
    attachRenderer()
    resize()
    ;(gpu.domElement as HTMLCanvasElement).remove()
    gpu.dispose()
  }
  $('prev').onclick = () => select(-1)
  $('next').onclick = () => select(1)
  $('settings').onclick = () => panel(true)
  $('start').onclick = () => openEvent('quick')
  $('trial').onclick = () => openEvent('time')
  $('weekend').onclick = () => openEvent('qualifying')
  let auto = innerWidth < 950 ? 1 : 2,
    frames = 0,
    elapsed = 0
  function resize() {
    grade = prefs.quality ? prefs.quality - 1 : auto
    if (world) world.sun.castShadow = grade === 2 && cfg.weather !== 3
    renderer.setPixelRatio(
      Math.min([0.85, 1.25, 1.75][grade], devicePixelRatio),
    )
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
  }
  window.onresize = resize
  resize()
  let last = performance.now(),
    previous = ''
  function frame(now: number) {
    const frameSeconds = (now - last) / 1000
    const delta = Math.min(0.12, frameSeconds)
    last = now
    control.poll()
    if (state === 'pause' || state === 'results') {
      requestAnimationFrame(frame)
      return
    }
    if (previous !== state) {
      frames = elapsed = 0
      resize()
      previous = state
    }
    camera.clearViewOffset()
    const scene = state === 'race' ? drive(delta) : garage(delta)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    if (state === 'race' && !prefs.quality) {
      elapsed += Math.min(frameSeconds, 0.25)
      frames++
      if (
        !attempted &&
        !(renderer instanceof T.WebGLRenderer) &&
        elapsed > 1.8 &&
        frames / elapsed < 23 &&
        !document.hidden
      ) {
        auto = Math.min(1, auto)
        switchToWebGL()
        frames = elapsed = 0
      }
      if (elapsed > 4) {
        if (frames / elapsed < 41 && auto > 0) {
          auto--
          resize()
        }
        frames = elapsed = 0
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  await Promise.all([fetchModel(1), fetchModel(2)])
  for (const id of ['start', 'trial', 'weekend'])
    $(id).removeAttribute('disabled')
  $('start').textContent = 'Carrera rápida'
}
boot().catch((e) => {
  console.error(e)
  $('start').textContent = 'Error de carga · revisa WebGL 2'
})
